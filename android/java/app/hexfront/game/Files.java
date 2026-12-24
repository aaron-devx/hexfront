package app.hexfront.game;

import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** The game's files, answered as if a web server sent them. The address is the one Android reserves for this. */
final class Files {
    static final String HOST = "appassets.androidplatform.net";

    private Files() {
    }

    /** From the path in an address to a name inside assets/www. */
    static String name(String path) {
        if (path == null || path.isEmpty() || path.equals("/")) {
            return "index.html";
        }
        return path.startsWith("/") ? path.substring(1) : path;
    }

    static String type(String name) {
        String end = name.substring(name.lastIndexOf('.') + 1);
        switch (end) {
            case "html":
                return "text/html";
            case "css":
                return "text/css";
            case "js":
                return "text/javascript";
            case "woff2":
                return "font/woff2";
            case "png":
                return "image/png";
            case "txt":
                return "text/plain";
            case "webmanifest":
                return "application/manifest+json";
            default:
                return "application/octet-stream";
        }
    }

    static WebResourceResponse found(String name, InputStream data) {
        String type = type(name);
        return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, 200, "OK", headers(), data);
    }

    static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers(), new ByteArrayInputStream(new byte[0]));
    }

    private static Map<String, String> headers() {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        return h;
    }
}
