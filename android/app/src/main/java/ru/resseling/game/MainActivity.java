package ru.resseling.game;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewAssetLoader;

import com.yandex.mobile.ads.common.AdError;
import com.yandex.mobile.ads.common.AdRequest;
import com.yandex.mobile.ads.common.AdRequestError;
import com.yandex.mobile.ads.common.ImpressionData;
import com.yandex.mobile.ads.common.YandexAds;
import com.yandex.mobile.ads.interstitial.InterstitialAd;
import com.yandex.mobile.ads.interstitial.InterstitialAdEventListener;
import com.yandex.mobile.ads.interstitial.InterstitialAdLoadListener;
import com.yandex.mobile.ads.interstitial.InterstitialAdLoader;
import com.yandex.mobile.ads.rewarded.Reward;
import com.yandex.mobile.ads.rewarded.RewardedAd;
import com.yandex.mobile.ads.rewarded.RewardedAdEventListener;
import com.yandex.mobile.ads.rewarded.RewardedAdLoadListener;
import com.yandex.mobile.ads.rewarded.RewardedAdLoader;

/** Игра лежит внутри приложения (assets/index.html), реклама — Yandex Mobile Ads. */
public class MainActivity extends ComponentActivity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final long RETRY_MS = 30_000;

    private WebView web;
    private boolean adsReady, showing;
    private RewardedAdLoader rewardLoader;
    private InterstitialAdLoader fullLoader;
    private RewardedAd reward;
    private InterstitialAd full;
    private boolean rewardLoading, fullLoading;
    private long rewardFail, fullFail;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bg));
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        // не залезаем под часы, вырез камеры, кнопки и клавиатуру
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, in) -> {
            Insets i = in.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);

        WebViewAssetLoader assets = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return assets.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (RuntimeException ignored) {
                }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                root.removeView(v);
                v.destroy();
                web = null;
                recreate();
                return true;
            }
        });
        web.addJavascriptInterface(new Ads(), "AndroidAds");

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (web == null) return;
                web.evaluateJavascript("window.__back?window.__back():0", r -> {
                    if (!"1".equals(r)) moveTaskToBack(true);
                });
            }
        });

        web.loadUrl("https://" + HOST + "/assets/index.html");

        YandexAds.initialize(this, () -> runOnUiThread(() -> {
            if (isDestroyed()) return;
            adsReady = true;
            rewardLoader = new RewardedAdLoader(this);
            fullLoader = new InterstitialAdLoader(this);
            loadReward();
            loadFull();
        }));
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onPause() {
        // пока открыт ролик, страницу не замораживаем: ей нужно узнать, что ролик досмотрен
        if (web != null && !showing) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (reward != null) reward.setAdEventListener(null);
        if (full != null) full.setAdEventListener(null);
        if (rewardLoader != null) rewardLoader.cancelLoading();
        if (fullLoader != null) fullLoader.cancelLoading();
        if (web != null) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private final class Ads {
        @JavascriptInterface
        public void show(String kind) {
            runOnUiThread(() -> {
                if ("reward".equals(kind)) showReward();
                else showFull();
            });
        }
    }

    private void event(String kind, String e) {
        if (web != null) web.evaluateJavascript("window.__adEvent&&window.__adEvent('" + kind + "','" + e + "')", null);
    }

    private void loadReward() {
        if (!adsReady || rewardLoading || reward != null) return;
        rewardLoading = true;
        rewardLoader.loadAd(new AdRequest.Builder(BuildConfig.AD_REWARD).build(), new RewardedAdLoadListener() {
            @Override
            public void onAdLoaded(RewardedAd ad) {
                rewardLoading = false;
                reward = ad;
            }

            @Override
            public void onAdFailedToLoad(AdRequestError e) {
                // сразу не повторяем: следующая попытка — когда игрок нажмёт кнопку
                rewardLoading = false;
                rewardFail = System.currentTimeMillis();
            }
        });
    }

    private void loadFull() {
        if (!adsReady || fullLoading || full != null) return;
        fullLoading = true;
        fullLoader.loadAd(new AdRequest.Builder(BuildConfig.AD_FULL).build(), new InterstitialAdLoadListener() {
            @Override
            public void onAdLoaded(InterstitialAd ad) {
                fullLoading = false;
                full = ad;
            }

            @Override
            public void onAdFailedToLoad(AdRequestError e) {
                fullLoading = false;
                fullFail = System.currentTimeMillis();
            }
        });
    }

    private void showReward() {
        RewardedAd ad = reward;
        if (ad == null || showing) {
            event("reward", "error");
            if (System.currentTimeMillis() - rewardFail > RETRY_MS) loadReward();
            return;
        }
        reward = null;
        showing = true;
        ad.setAdEventListener(new RewardedAdEventListener() {
            @Override public void onAdShown() { }
            @Override public void onAdClicked() { }
            @Override public void onAdImpression(ImpressionData d) { }
            @Override public void onRewarded(Reward r) { event("reward", "rewarded"); }
            @Override public void onAdFailedToShow(AdError e) { end("error"); }
            @Override public void onAdDismissed() { end("closed"); }

            private void end(String e) {
                ad.setAdEventListener(null);
                showing = false;
                event("reward", e);
                loadReward();
            }
        });
        ad.show(this);
    }

    private void showFull() {
        InterstitialAd ad = full;
        if (ad == null || showing) {
            event("full", "error");
            if (System.currentTimeMillis() - fullFail > RETRY_MS) loadFull();
            return;
        }
        full = null;
        showing = true;
        ad.setAdEventListener(new InterstitialAdEventListener() {
            @Override public void onAdShown() { }
            @Override public void onAdClicked() { }
            @Override public void onAdImpression(ImpressionData d) { }
            @Override public void onAdFailedToShow(AdError e) { end("error"); }
            @Override public void onAdDismissed() { end("closed"); }

            private void end(String e) {
                ad.setAdEventListener(null);
                showing = false;
                event("full", e);
                loadFull();
            }
        });
        ad.show(this);
    }
}
