/**
 * Skrip kecil di <head>, dijalankan sebelum tampilan pertama agar nominal dan warna tidak berkedip.
 * Harus di berkas tanpa "use client": layout (server) tidak bisa membaca nilai dari modul klien.
 */
export const PRIVACY_KEY = "kk:hide-amounts";
export const THEME_KEY = "kk:theme";

export const PRIVACY_BOOT_SCRIPT = `try{if(localStorage.getItem("${PRIVACY_KEY}")==="1")document.documentElement.classList.add("hide-amounts")}catch(e){}`;

/** Dijalankan sebelum tampilan pertama agar tidak berkedip. Tanpa pilihan: gelap, sesuai rancangan utamanya. */
export const THEME_BOOT_SCRIPT = `(function(){var q=matchMedia("(prefers-color-scheme: dark)");window.__kkTheme=function(){var t=null;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}document.documentElement.classList.toggle("dark",t!=="light"&&(t!=="system"||q.matches))};window.__kkTheme();q.addEventListener("change",window.__kkTheme)})()`;
