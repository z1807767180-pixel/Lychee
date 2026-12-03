package dev.lychee.pilot;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;

/** Drives the production recovery state machine from actual browser navigation events. */
public final class AndroidEntryRecoveryProbe implements EntryRecovery.Host {
    private boolean online = true;
    private Runnable timer;
    private final List<String> actions = new ArrayList<>();
    private final EntryRecovery recovery = new EntryRecovery(this);

    public boolean online() { return online; }
    public void after(long delay, Runnable action) {
        if (timer != null) throw new AssertionError("two timers");
        timer = action;
        actions.add("timer=" + delay);
    }
    public void cancel(Runnable action) {
        if (timer != action) throw new AssertionError("cancelled different timer");
        timer = null;
        actions.add("cancel");
    }
    public void reload() { actions.add("reload"); }
    public void unavailable() { actions.add("unavailable"); }
    public void clearError() { actions.add("clear"); }
    public void appReady() { actions.add("ready"); }

    private void drive(String command) {
        String[] args = command.split(" ");
        switch (args[0]) {
            case "start": recovery.started(); break;
            case "response": recovery.response(Integer.parseInt(args[1])); break;
            case "render": recovery.rendered(recovery.document(), "\"" + args[1] + "\""); break;
            case "stale": recovery.rendered(recovery.document()-1, "\"app\""); break;
            case "error": recovery.networkError(Boolean.parseBoolean(args[1])); break;
            case "network": online = Boolean.parseBoolean(args[1]); break;
            case "launch": recovery.offlineAtLaunch(); break;
            case "resume": recovery.resume(); break;
            case "pause": recovery.pause(); break;
            case "manual": recovery.manualRetry(); break;
            case "tick":
                Runnable next = timer;
                timer = null;
                if (next != null) next.run();
                break;
            default: throw new AssertionError(command);
        }
    }

    public static void main(String[] args) throws Exception {
        if (args.length == 1 && args[0].equals("script")) {
            System.out.println(EntryRecovery.CLASSIFY);
            return;
        }
        AndroidEntryRecoveryProbe probe = new AndroidEntryRecoveryProbe();
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in));
        for (String command; (command = input.readLine()) != null;) {
            probe.actions.clear();
            probe.drive(command);
            System.out.println(String.join(",", probe.actions));
        }
    }
}
