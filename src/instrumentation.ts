/**
 * Sunucu tarafı zamanlayıcı: uygulama kapalıyken de (sekme kapalı) süreç ayakta
 * olduğu sürece 5 dakikada bir kupon üretimi / durum güncellemesi / sonuç
 * notlama çalışır.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const globalScope = globalThis as typeof globalThis & { __polattipsScheduler?: boolean };
  if (globalScope.__polattipsScheduler) return;
  globalScope.__polattipsScheduler = true;

  const { runCouponTick } = await import("./lib/coupons");

  const tick = () => {
    runCouponTick().catch(() => {
      /* ağ hataları bir sonraki turda tekrar denenir */
    });
  };

  // Soğuk açılışta ilk sayfa isteğiyle yarışmasın diye ilk tur 60 sn sonra.
  setTimeout(tick, 60_000);
  setInterval(tick, 5 * 60_000);
}
