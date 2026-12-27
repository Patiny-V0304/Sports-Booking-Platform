package vn.sannha.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;

/** Only the APK supplies HTML and scripts. USB mode forwards API requests to the local gateway. */
public final class MainActivity extends Activity {
    private static final String DEMO = "https://demo.sannha.invalid";
    private static final String USB = "http://localhost:5173";
    private FrameLayout root;
    private WebView browser;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        open(DEMO);
    }

    private void open(String origin) {
        // Destroy the previous navigation stack when switching data sets.
        if (browser != null) {
            root.removeView(browser);
            browser.destroy();
        }
        browser = new WebView(this);
        WebSettings settings = browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(browser, false);
        browser.setWebChromeClient(new WebChromeClient());
        browser.setWebViewClient(new AppClient(origin));
        root.addView(browser);
        browser.loadUrl(origin + "/");
    }

    private final class AppClient extends WebViewClient {
        private final String origin;
        AppClient(String origin) { this.origin = origin; }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri uri = req.getUrl();
            if (!uri.toString().startsWith(origin + "/")) return missing();
            String path = uri.getPath();
            if (path == null || path.contains("..") || path.contains("\\")) return missing();
            if (path.startsWith("/api/")) {
                if (USB.equals(origin) && !req.isForMainFrame() && path.startsWith("/api/v1/")) return null;
                return missing();
            }
            if (!"GET".equals(req.getMethod())) return missing();
            String file = req.isForMainFrame() ? "index.html" : path.substring(1);
            String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(file.substring(file.lastIndexOf('.') + 1));
            if (file.endsWith(".js")) mime = "application/javascript";
            if (file.endsWith(".svg")) mime = "image/svg+xml";
            if (mime == null) return missing();
            try {
                return new WebResourceResponse(mime, "UTF-8", getAssets().open(file));
            } catch (IOException error) { return missing(); }
        }

        private WebResourceResponse missing() {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri uri = req.getUrl();
            if (!req.isForMainFrame()) return true;
            if (uri.toString().startsWith(origin + "/")) return uri.getPath().startsWith("/api/");
            if (!req.hasGesture()) return true;
            try {
                if ("sannha".equals(uri.getScheme())) {
                    if ("connection".equals(uri.getHost())) chooseMode(origin);
                    if ("share".equals(uri.getHost())) {
                        String text = uri.getQueryParameter("text");
                        if (text != null && text.length() <= 2048)
                            startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                                .setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Chia sẻ sân"));
                    }
                    if ("calendar".equals(uri.getHost())) addEvent(uri);
                } else if ("tel".equals(uri.getScheme()) && uri.getSchemeSpecificPart().matches("[+]?[0-9]{9,15}")) {
                    startActivity(new Intent(Intent.ACTION_DIAL, uri));
                } else if ("https".equals(uri.getScheme())) {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
                }
            } catch (ActivityNotFoundException | IllegalArgumentException e) {
                message("Không thể mở ứng dụng phù hợp trên điện thoại.");
            }
            return true;
        }
    }

    private void addEvent(Uri uri) {
        long start = Long.parseLong(uri.getQueryParameter("start"));
        long end = Long.parseLong(uri.getQueryParameter("end"));
        if (start <= 0 || end <= start) return;
        startActivity(new Intent(Intent.ACTION_INSERT, CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.Events.TITLE, uri.getQueryParameter("title"))
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, start)
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, end));
    }

    private void chooseMode(String current) {
        boolean demo = DEMO.equals(current);
        new AlertDialog.Builder(this).setTitle(demo ? "Kết nối máy chủ qua USB?" : "Chuyển sang dữ liệu mẫu?")
            .setMessage(demo
                ? "Dùng cáp USB với máy tính chạy Sân Nhà và chạy connect-usb.ps1 trước. Chỉ dùng tài khoản thử nghiệm. Dữ liệu mẫu được giữ riêng trên điện thoại."
                : "Các thao tác tiếp theo chỉ dùng dữ liệu có trên điện thoại. Hãy đăng xuất trước nếu dùng máy chung.")
            .setNegativeButton("Hủy", null)
            .setPositiveButton(demo ? "Kết nối" : "Dùng bản mẫu", (dialog, which) -> {
                if (demo) connect(); else open(DEMO);
            }).show();
    }

    private void connect() {
        WebView previous = browser;
        new Thread(() -> {
            HttpURLConnection probe = null;
            boolean ready = false;
            try {
                probe = (HttpURLConnection) new URL(USB + "/api/v1/payments/config").openConnection();
                probe.setInstanceFollowRedirects(false);
                probe.setConnectTimeout(3500);
                probe.setReadTimeout(3500);
                String type = probe.getContentType();
                ready = probe.getResponseCode() == 200 && type != null && type.contains("application/json");
            } catch (IOException ignored) {
                // Stay in demo mode when the USB tunnel or backend is unavailable.
            } finally { if (probe != null) probe.disconnect(); }
            boolean ok = ready;
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing() || previous != browser) return;
                if (ok) open(USB);
                else message("Chưa kết nối được. Kiểm tra Gateway, Booking và cáp USB rồi thử lại.");
            });
        }).start();
    }

    private void message(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }

    @Override public void onBackPressed() {
        WebView active = browser;
        active.evaluateJavascript("window.dispatchEvent(new Event('sannha-back',{cancelable:true}))", result -> {
            if (active == browser && !"false".equals(result)) moveTaskToBack(true);
        });
    }

    @Override protected void onPause() {
        browser.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        browser.onResume();
    }

    @Override protected void onDestroy() {
        root.removeView(browser);
        browser.destroy();
        browser = null;
        super.onDestroy();
    }
}
