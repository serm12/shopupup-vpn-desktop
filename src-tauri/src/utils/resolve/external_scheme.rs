//! ShopUpUp: handle `clash://` / `clash-verge://` links clicked inside the embedded
//! account panel directly in-process, instead of letting WebView2 show the
//! "This site is trying to open ShopUpUp" external-protocol prompt.

use clash_verge_logging::{Type, logging};
use tauri::WebviewWindow;
use webview2_com::{
    LaunchingExternalUriSchemeEventHandler,
    Microsoft::Web::WebView2::Win32::{ICoreWebView2_18, ICoreWebView2LaunchingExternalUriSchemeEventArgs},
};
use windows_core_062::{Interface as _, PWSTR};

use crate::process::AsyncHandler;

const APP_SCHEMES: [&str; 2] = ["clash://", "clash-verge://"];

fn is_app_scheme(uri: &str) -> bool {
    let lower = uri.trim().to_ascii_lowercase();
    APP_SCHEMES.iter().any(|scheme| lower.starts_with(scheme))
}

fn handle_launch(args: &ICoreWebView2LaunchingExternalUriSchemeEventArgs) -> windows_core_062::Result<()> {
    let mut raw = PWSTR::null();
    // SAFETY: WebView2 writes a CoTaskMem-allocated string that `take_pwstr` frees.
    unsafe { args.Uri(&mut raw)? };
    let uri = webview2_com::take_pwstr(raw);

    if !is_app_scheme(&uri) {
        return Ok(());
    }

    // SAFETY: plain COM setter on a live event-args object.
    unsafe { args.SetCancel(true)? };

    AsyncHandler::spawn(move || async move {
        super::resolve_scheme(&uri).await;
    });
    Ok(())
}

pub(crate) fn install(window: &WebviewWindow) {
    let result = window.with_webview(|webview| {
        let handler = LaunchingExternalUriSchemeEventHandler::create(Box::new(|_sender, args| {
            if let Some(args) = args
                && let Err(err) = handle_launch(&args)
            {
                logging!(warn, Type::Window, "处理内嵌页面协议链接失败: {err}");
            }
            Ok(())
        }));

        let register = || -> windows_core_062::Result<()> {
            // SAFETY: the controller belongs to this live webview; ICoreWebView2_18 is
            // available on WebView2 Runtime >= 1.0.1185 and the cast fails gracefully otherwise.
            unsafe {
                let core = webview.controller().CoreWebView2()?;
                let core18: ICoreWebView2_18 = core.cast()?;
                let mut token = 0;
                core18.add_LaunchingExternalUriScheme(&handler, &mut token)?;
            }
            Ok(())
        };

        if let Err(err) = register() {
            logging!(warn, Type::Window, "注册内嵌页面协议拦截失败: {err}");
        }
    });

    if let Err(err) = result {
        logging!(warn, Type::Window, "无法访问 WebView2 实例: {err}");
    }
}
