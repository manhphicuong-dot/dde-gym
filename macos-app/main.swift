import Cocoa
import WebKit

class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var webView: WKWebView!
    let urlKey = "GymAIWebAppURL"

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMainMenu()

        let screenFrame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 900)
        let width: CGFloat = 460
        let height: CGFloat = min(880, screenFrame.height - 40)
        let x = screenFrame.midX - width / 2
        let y = screenFrame.midY - height / 2

        window = NSWindow(
            contentRect: NSRect(x: x, y: y, width: width, height: height),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Gym AI"
        window.minSize = NSSize(width: 375, height: 600)
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = NSColor(red: 11/255, green: 15/255, blue: 23/255, alpha: 1)
        window.titlebarAppearsTransparent = true
        window.setFrameAutosaveName("GymAIMainWindow")

        let config = WKWebViewConfiguration()
        config.websiteDataStore = WKWebsiteDataStore.default()
        config.preferences.javaScriptCanOpenWindowsAutomatically = true
        config.userContentController.add(self, name: "gymAIHost")

        webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.customUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
        webView.setValue(false, forKey: "drawsBackground")

        window.contentView?.addSubview(webView)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        loadSavedOrSetup()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func loadSavedOrSetup() {
        if let saved = UserDefaults.standard.string(stringForKey: urlKey),
           let url = URL(string: saved),
           saved.hasPrefix("https://script.google.com/") {
            webView.load(URLRequest(url: url))
        } else if let bundledURL = Bundle.main.url(forResource: "index", withExtension: "html"),
                  let html = try? String(contentsOf: bundledURL, encoding: .utf8) {
            // Dùng baseURL https:// để YouTube iframe nhận Referer hợp lệ (tránh lỗi 153) và giữ localStorage ổn định
            webView.loadHTMLString(html, baseURL: URL(string: "https://gymai.local/"))
        } else {
            showSetupPage()
        }
    }

    func showSetupPage(errorMsg: String? = nil) {
        let currentURL = UserDefaults.standard.string(forKey: urlKey) ?? ""
        let escapedURL = currentURL
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "\"", with: "&quot;")
            .replacingOccurrences(of: "<", with: "&lt;")
        let errorBlock = errorMsg != nil
            ? "<div style='background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.4);color:#FCA5A5;padding:10px 12px;border-radius:8px;font-size:13px;margin-bottom:14px;'>\(errorMsg!)</div>"
            : ""

        let html = """
        <!DOCTYPE html>
        <html lang="vi">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
              background: #0B0F17;
              color: #F8FAFC;
              min-height: 100vh;
              display: flex;
              align-items: center;
              justify-content: center;
              padding: 24px;
            }
            .card {
              width: 100%;
              max-width: 380px;
              background: rgba(18, 24, 38, 0.92);
              border: 1px solid rgba(255, 255, 255, 0.1);
              border-radius: 16px;
              padding: 26px 22px;
              box-shadow: 0 12px 36px rgba(0,0,0,0.45);
            }
            .logo {
              display: inline-flex;
              align-items: center;
              gap: 8px;
              font-size: 22px;
              font-weight: 800;
              background: linear-gradient(135deg, #10B981, #3B82F6);
              -webkit-background-clip: text;
              -webkit-text-fill-color: transparent;
              margin-bottom: 8px;
            }
            .desc {
              color: #94A3B8;
              font-size: 13px;
              line-height: 1.5;
              margin-bottom: 18px;
            }
            label {
              display: block;
              font-size: 12px;
              font-weight: 600;
              color: #CBD5E1;
              margin-bottom: 6px;
            }
            input {
              width: 100%;
              padding: 11px 12px;
              border-radius: 10px;
              border: 1px solid rgba(255,255,255,0.14);
              background: #151D2E;
              color: #F8FAFC;
              font-size: 13px;
              outline: none;
              margin-bottom: 14px;
            }
            input:focus {
              border-color: #10B981;
              box-shadow: 0 0 0 3px rgba(16,185,129,0.2);
            }
            button {
              width: 100%;
              padding: 12px;
              border: none;
              border-radius: 10px;
              background: linear-gradient(135deg, #059669, #10B981);
              color: #fff;
              font-size: 14px;
              font-weight: 700;
              cursor: pointer;
            }
            button:hover { opacity: 0.94; }
            .hint {
              margin-top: 16px;
              padding-top: 14px;
              border-top: 1px solid rgba(255,255,255,0.08);
              font-size: 12px;
              color: #64748B;
              line-height: 1.5;
            }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="logo">🏋️ Gym AI</div>
            <p class="desc">Kết nối ứng dụng macOS với Google Apps Script Web App của bạn để đồng bộ dữ liệu Google Sheets & Gemini AI.</p>
            \(errorBlock)
            <label for="urlInput">URL Web App (Google Apps Script)</label>
            <input id="urlInput" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="\(escapedURL)" autofocus />
            <button onclick="saveUrl()">Lưu &amp; Mở Gym AI</button>
            <div class="hint">
              Cách lấy URL: Mở Google Apps Script → <strong>Triển khai (Deploy)</strong> → <strong>Quản lý các bản triển khai</strong> → copy đường dẫn <strong>Ứng dụng web</strong>.<br><br>
              Phím tắt: <strong>⌘R</strong> tải lại • <strong>⌘⇧U</strong> đổi URL bất cứ lúc nào.
            </div>
          </div>
          <script>
            function saveUrl() {
              var v = (document.getElementById('urlInput').value || '').trim();
              window.webkit.messageHandlers.gymAIHost.postMessage({ action: 'saveUrl', url: v });
            }
            document.getElementById('urlInput').addEventListener('keydown', function(e) {
              if (e.key === 'Enter') saveUrl();
            });
          </script>
        </body>
        </html>
        """
        webView.loadHTMLString(html, baseURL: nil)
    }

    // MARK: - WKScriptMessageHandler
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }
        if action == "saveUrl" {
            let raw = (body["url"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if raw.contains("docs.google.com/spreadsheets") {
                showSetupPage(errorMsg: "Đây là link Google Sheets, không phải link Web App! Hãy dán link có dạng https://script.google.com/macros/s/.../exec")
                return
            }
            guard raw.hasPrefix("https://"), let url = URL(string: raw) else {
                showSetupPage(errorMsg: "URL chưa hợp lệ. Vui lòng dán link bắt đầu bằng https://script.google.com/...")
                return
            }
            UserDefaults.standard.set(raw, forKey: urlKey)
            webView.load(URLRequest(url: url))
        } else if action == "useOfflineApp" {
            UserDefaults.standard.removeObject(forKey: urlKey)
            loadSavedOrSetup()
        }
    }

    // MARK: - WKUIDelegate (alert / confirm / prompt / target="_blank")
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = "Gym AI"
        alert.informativeText = message
        alert.addButton(withTitle: "OK")
        alert.beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = "Xác nhận"
        alert.informativeText = message
        alert.addButton(withTitle: "Đồng ý")
        alert.addButton(withTitle: "Hủy")
        alert.beginSheetModal(for: window) { resp in
            completionHandler(resp == .alertFirstButtonReturn)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = "Gym AI"
        alert.informativeText = prompt
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24))
        input.stringValue = defaultText ?? ""
        alert.accessoryView = input
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Hủy")
        alert.beginSheetModal(for: window) { resp in
            completionHandler(resp == .alertFirstButtonReturn ? input.stringValue : nil)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    // MARK: - Menu Actions
    func setupMainMenu() {
        let mainMenu = NSMenu()

        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Tải lại trang", action: #selector(reloadPage), keyEquivalent: "r")
        appMenu.addItem(withTitle: "Đổi URL Web App...", action: #selector(changeAppURL), keyEquivalent: "U")
        appMenu.addItem(withTitle: "Mở trong Safari", action: #selector(openInBrowser), keyEquivalent: "o")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Ẩn Gym AI", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "Thoát Gym AI", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appMenuItem.submenu = appMenu

        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "Sửa")
        editMenu.addItem(withTitle: "Cắt", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Sao chép", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Dán", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Chọn tất cả", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenuItem.submenu = editMenu

        NSApp.mainMenu = mainMenu
    }

    @objc func reloadPage() {
        webView.reload()
    }

    @objc func changeAppURL() {
        showSetupPage()
    }

    @objc func openInBrowser() {
        if let url = webView.url, url.scheme == "https" {
            NSWorkspace.shared.open(url)
        } else if let saved = UserDefaults.standard.string(forKey: urlKey), let url = URL(string: saved) {
            NSWorkspace.shared.open(url)
        }
    }
}

extension UserDefaults {
    func string(stringForKey key: String) -> String? {
        return self.string(forKey: key)
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
