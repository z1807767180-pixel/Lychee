package dev.lychee.pilot;

/** Main-thread recovery for the official entry document. A normal, still-loading
 * navigation has no retry timer. Only a failed request or a provider page can arm one. */
final class EntryRecovery {
    interface Host {
        boolean online();
        void after(long delay, Runnable action);
        void cancel(Runnable action);
        void reload();
        void unavailable();
        void clearError();
        void appReady();
    }

    static final String CLASSIFY = "(function(){"
        + "if(document.getElementById('lychee-launch') || typeof window.lycheeTimeoutSignal==='function'"
        + " || document.querySelector('script[src*=\"/launch/start.js\"]'))return 'app';"
        + "var t=document.title+' '+(document.body?document.body.innerText.slice(0,1500):'');"
        + "return /service\\s+waking\\s+up/i.test(t)||(/application\\s+loading/i.test(t)&&/render/i.test(t))?'waking':'other';})()";

    // The hosting provider documents about a minute for a free service to start.
    private static final int[] DELAYS = {5, 10, 15, 20, 25, 30};
    private enum State { LOADING, RETRY, READY, OFFLINE, FAILED }
    private final Host host;
    private State state = State.LOADING;
    private int attempt, generation, http;
    private boolean foreground, scheduled;
    private final Runnable timer = this::retryIfWaiting;

    EntryRecovery(Host host) { this.host = host; }
    int document() { return generation; }
    boolean ready() { return state == State.READY; }
    boolean visible() { return foreground; }

    void started() {
        generation++;
        http = 0;
        state = State.LOADING;
        cancel();
    }

    void response(int status) {
        http = status;
        if (status >= 400 && !temporary(status)) fail(false);
        // A 502/503/504 response can contain a real provider waiting page.
        // Let it commit before retrying; do not interrupt a slow body or redirect.
    }

    void networkError(boolean transientError) {
        if (!host.online()) fail(true);
        else if (transientError) waitForHost();
        else fail(false);
    }

    void rendered(int document, String kind) {
        if (document != generation) return;
        if (http >= 400 && !temporary(http)) return;
        if ("\"app\"".equals(kind) && http < 400) {
            if (!host.online()) { fail(true); return; }
            if (state == State.READY) return;
            state = State.READY;
            attempt = 0;
            cancel();
            host.clearError();
            host.appReady();
        } else if (temporary(http) || "\"waking\"".equals(kind)) {
            waitForHost();
        } else if (state == State.LOADING) {
            fail(!host.online());
        }
    }

    private static boolean temporary(int status) { return status == 502 || status == 503 || status == 504; }

    void resume() {
        foreground = true;
        if (state == State.OFFLINE && host.online()) manualRetry();
        else if (state == State.OFFLINE || state == State.FAILED) host.unavailable();
        else if (state == State.RETRY) schedule();
    }

    void pause() { foreground = false; cancel(); }

    void offlineAtLaunch() { if (!host.online()) fail(true); }

    void manualRetry() {
        if (!host.online()) { fail(true); return; }
        attempt = 0;
        reload();
    }

    private void waitForHost() {
        if (!host.online()) { fail(true); return; }
        if (attempt >= DELAYS.length) { fail(false); return; }
        state = State.RETRY;
        if (foreground) schedule();
    }

    private void schedule() {
        if (!scheduled) {
            scheduled = true;
            host.after(1000L * DELAYS[attempt], timer);
        }
    }

    private void retryIfWaiting() {
        scheduled = false;
        if (!foreground || state != State.RETRY) return;
        if (!host.online()) { fail(true); return; }
        attempt++;
        reload();
    }

    private void reload() {
        started(); // Invalidate asynchronous inspections before calling back into WebView.
        host.clearError();
        host.reload();
    }

    private void cancel() {
        if (scheduled) host.cancel(timer);
        scheduled = false;
    }

    private void fail(boolean offline) {
        state = offline ? State.OFFLINE : State.FAILED;
        cancel();
        if (foreground) host.unavailable();
    }
}
