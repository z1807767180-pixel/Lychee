package dev.lychee.pilot;

import android.graphics.Bitmap;
import android.os.SystemClock;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.lifecycle.Lifecycle;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

/** The real Activity owns timers, dialog and lifecycle. Only synthetic document responses
 * are substituted by the test WebViewClient; the signed app contains no test URLs or hooks. */
@RunWith(AndroidJUnit4.class)
public final class EntryRecoveryWebViewTest {
    private static final String URL = "https://" + MainActivity.HOST + "/mobile/index.html?fixture=entry";
    private static WebResourceResponse html(int status, String body) {
        return new WebResourceResponse("text/html","utf-8", status, status == 200 ? "OK" : "Unavailable",
                Collections.singletonMap("Cache-Control","no-store"),
                new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }

    private String body(ActivityScenario<MainActivity> scene) throws Exception {
        AtomicReference<String> result = new AtomicReference<>();
        CountDownLatch latch = new CountDownLatch(1);
        scene.onActivity(a->a.getBridge().getWebView().evaluateJavascript("document.body && document.body.innerText",
                value->{ result.set(value); latch.countDown(); }));
        assertTrue(latch.await(3,TimeUnit.SECONDS));
        return String.valueOf(result.get());
    }

    private void simulate(int firstStatus, boolean providerPage, boolean pause, boolean slow) throws Exception {
        AtomicInteger pages = new AtomicInteger(), missingImages = new AtomicInteger();
        CountDownLatch firstFinished = new CountDownLatch(1);
        try (ActivityScenario<MainActivity> scene=ActivityScenario.launch(MainActivity.class)) {
            scene.onActivity(a->{
                WebView web = a.getBridge().getWebView();
                web.stopLoading();
                WebViewClient real = web.getWebViewClient();
                web.setWebViewClient(new WebViewClient() {
                    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                        if (!req.isForMainFrame()) { missingImages.incrementAndGet(); return html(503,""); }
                        if (!URL.equals(req.getUrl().toString())) return html(404,"Unknown fixture");
                        int request = pages.incrementAndGet();
                        if (request == 1 && slow) SystemClock.sleep(6500);
                        if (request == 1 && providerPage) return html(firstStatus,
                                "<title>Application loading</title><main>Render · SERVICE WAKING UP</main>");
                        if (request == 1 && firstStatus >= 400) return html(firstStatus,"Temporarily unavailable");
                        return html(200,"<section id='lychee-launch'>FixtureApp</section><img src='/mobile/missing.png'>");
                    }
                    @Override public void onPageStarted(WebView v,String url,Bitmap icon) {
                        if (URL.equals(url)) real.onPageStarted(v,url,icon);
                    }
                    @Override public void onPageCommitVisible(WebView v,String url) {
                        if (URL.equals(url)) real.onPageCommitVisible(v,url);
                    }
                    @Override public void onPageFinished(WebView v,String url) {
                        if (URL.equals(url)) { real.onPageFinished(v,url); firstFinished.countDown(); }
                    }
                    @Override public void onReceivedHttpError(WebView v,WebResourceRequest req,WebResourceResponse res) {
                        if (URL.equals(req.getUrl().toString()) || !req.isForMainFrame()) real.onReceivedHttpError(v,req,res);
                    }
                    @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError err) {
                        if (URL.equals(req.getUrl().toString()) || !req.isForMainFrame()) real.onReceivedError(v,req,err);
                    }
                });
                web.loadUrl(URL);
            });
            assertTrue(firstFinished.await(20,TimeUnit.SECONDS));
            if (pause) {
                scene.moveToState(Lifecycle.State.CREATED);
                SystemClock.sleep(6000);
                assertEquals("no retries in background",1,pages.get());
                scene.moveToState(Lifecycle.State.RESUMED);
            }
            long end=SystemClock.elapsedRealtime()+18000;
            while (!body(scene).contains("FixtureApp") && SystemClock.elapsedRealtime()<end) SystemClock.sleep(100);
            assertTrue(body(scene).contains("FixtureApp"));
            assertEquals(providerPage || firstStatus>=400 ? 2 : 1,pages.get());
            assertTrue("received subresource 503",missingImages.get()>0);
            androidx.test.espresso.Espresso.onView(androidx.test.espresso.matcher.ViewMatchers.withText("暂时打不开荔枝"))
                    .check(androidx.test.espresso.assertion.ViewAssertions.doesNotExist());
            scene.moveToState(Lifecycle.State.CREATED); scene.moveToState(Lifecycle.State.RESUMED);
            assertEquals("healthy warm resume does not reload",providerPage || firstStatus>=400 ? 2 : 1,pages.get());
        }
    }

    @Test public void wakingWith200SurvivesBackground() throws Exception { simulate(200,true,true,false); }
    @Test public void wakingWith503RecoversWithoutTap() throws Exception { simulate(503,true,false,false); }
    @Test public void gatewayErrorRecoversWithoutTap() throws Exception { simulate(502,false,false,false); }
    @Test public void slowSuccessAndBadSubresourceDoNotReload() throws Exception { simulate(200,false,false,true); }
}
