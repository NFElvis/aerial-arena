// A minimal synchronous Node-API binding. No handles or pointers are retained
// across calls or shared between Node workers.
use super::*;
use std::ffi::{c_char, c_void};
use std::ptr::null_mut;

type Handle = *mut c_void;
type Callback = unsafe extern "C" fn(Handle, Handle) -> Handle;
const FLOAT64_ARRAY: i32 = 8;

#[cfg_attr(
    windows,
    link(name = "node.exe", kind = "raw-dylib", modifiers = "+verbatim")
)]
extern "C" {
    fn napi_get_cb_info(
        env: Handle,
        info: Handle,
        argc: *mut usize,
        argv: *mut Handle,
        this: *mut Handle,
        data: *mut Handle,
    ) -> i32;
    fn napi_get_typedarray_info(
        env: Handle,
        value: Handle,
        kind: *mut i32,
        len: *mut usize,
        data: *mut Handle,
        buffer: *mut Handle,
        offset: *mut usize,
    ) -> i32;
    fn napi_is_arraybuffer(env: Handle, value: Handle, result: *mut bool) -> i32;
    fn napi_create_function(
        env: Handle,
        name: *const c_char,
        len: usize,
        cb: Callback,
        data: Handle,
        out: *mut Handle,
    ) -> i32;
    fn napi_throw_type_error(env: Handle, code: *const c_char, message: *const c_char) -> i32;
}

unsafe extern "C" fn run(env: Handle, info: Handle) -> Handle {
    let (mut argc, mut arg) = (1, null_mut());
    let (mut kind, mut len, mut data, mut buffer) = (0, 0, null_mut(), null_mut());
    let mut local = false;
    if napi_get_cb_info(env, info, &mut argc, &mut arg, null_mut(), null_mut()) != 0
        || argc != 1
        || napi_get_typedarray_info(
            env,
            arg,
            &mut kind,
            &mut len,
            &mut data,
            &mut buffer,
            null_mut(),
        ) != 0
        || kind != FLOAT64_ARRAY
        || len != WORDS
        || data.is_null()
        || !data.cast::<Pad>().is_aligned()
        || napi_is_arraybuffer(env, buffer, &mut local) != 0
        || !local
    {
        napi_throw_type_error(
            env,
            null_mut(),
            c"Expected a private flight scratchpad".as_ptr(),
        );
        return null_mut();
    }
    // A non-detached, non-shared, aligned Float64Array of exactly WORDS
    // elements. dispatch never calls JavaScript or resizes its backing store.
    dispatch(&mut *data.cast::<Pad>());
    arg
}

#[no_mangle]
unsafe extern "C" fn napi_register_module_v1(env: Handle, _exports: Handle) -> Handle {
    let mut output = null_mut();
    napi_create_function(env, c"run".as_ptr(), 3, run, null_mut(), &mut output);
    output
}
