//! libm implementations differ by ulps. Use the *host* Math operations,
//! including V8's two-argument scaled hypot. Never enable fast-math or FMA.
//! The native adapter is for the Node 24 x64 releases only. The web build
//! imports Math directly and also serves as the portable fallback.
#[cfg(target_arch = "wasm32")]
mod host {
    #[link(wasm_import_module = "Math")]
    extern "C" {
        pub fn sin(x: f64) -> f64;
        pub fn cos(x: f64) -> f64;
        pub fn exp(x: f64) -> f64;
        pub fn atan2(y: f64, x: f64) -> f64;
    }
}

#[cfg(not(target_arch = "wasm32"))]
mod host {
    #[cfg_attr(
        windows,
        link(name = "node.exe", kind = "raw-dylib", modifiers = "+verbatim")
    )]
    extern "C" {
        #[cfg_attr(windows, link_name = "?sin@ieee754@base@v8@@YANN@Z")]
        #[cfg_attr(not(windows), link_name = "_ZN2v84base7ieee7543sinEd")]
        pub fn sin(x: f64) -> f64;
        #[cfg_attr(windows, link_name = "?cos@ieee754@base@v8@@YANN@Z")]
        #[cfg_attr(not(windows), link_name = "_ZN2v84base7ieee7543cosEd")]
        pub fn cos(x: f64) -> f64;
        #[cfg_attr(windows, link_name = "?exp@ieee754@base@v8@@YANN@Z")]
        #[cfg_attr(not(windows), link_name = "_ZN2v84base7ieee7543expEd")]
        pub fn exp(x: f64) -> f64;
        #[cfg_attr(windows, link_name = "?atan2@ieee754@base@v8@@YANNN@Z")]
        #[cfg_attr(not(windows), link_name = "_ZN2v84base7ieee7545atan2Edd")]
        pub fn atan2(y: f64, x: f64) -> f64;
    }
}

#[inline]
pub fn sin(x: f64) -> f64 {
    unsafe { host::sin(x) }
}
#[inline]
pub fn cos(x: f64) -> f64 {
    unsafe { host::cos(x) }
}
#[inline]
pub fn exp(x: f64) -> f64 {
    unsafe { host::exp(x) }
}
#[inline]
pub fn atan2(y: f64, x: f64) -> f64 {
    unsafe { host::atan2(y, x) }
}

#[inline]
pub fn hypot(x: f64, y: f64) -> f64 {
    let m = x.abs().max(y.abs());
    if m == 0.0 {
        return 0.0;
    }
    let a = x / m;
    let b = y / m;
    (a * a + b * b).sqrt() * m
}
