"use client";

import { useEffect, useRef } from "react";

/**
 * 在 Capacitor 壳（原生 WebView）内注册一次本地通知「欢迎使用」。
 * 浏览器中访问网站时不会执行（Capacitor.isNativePlatform() 为 false）。
 */
export function CapacitorNativeInit() {
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    void (async () => {
      const { Capacitor } = await import("@capacitor/core");
      if (!Capacitor.isNativePlatform()) return;

      const { LocalNotifications } = await import(
        "@capacitor/local-notifications"
      );

      if (Capacitor.getPlatform() === "android") {
        await LocalNotifications.createChannel({
          id: "default",
          name: "默认通知",
          importance: 4,
          visibility: 1,
        });
      }

      const perm = await LocalNotifications.requestPermissions();
      if (perm.display !== "granted") return;

      const at = new Date(Date.now() + 1500);
      await LocalNotifications.schedule({
        notifications: [
          {
            id: 90001,
            title: "欢迎使用",
            body: "AI 个人事务助理已成功启动",
            schedule: { at },
            channelId: "default",
          },
        ],
      });
    })();
  }, []);

  return null;
}
