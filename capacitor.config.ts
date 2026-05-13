import type { CapacitorConfig } from "@capacitor/cli";
import { config as loadEnv } from "dotenv";
import { existsSync } from "fs";
import { resolve } from "path";

const root = __dirname;
if (existsSync(resolve(root, ".env.local"))) {
  loadEnv({ path: resolve(root, ".env.local") });
}
if (existsSync(resolve(root, ".env"))) {
  loadEnv({ path: resolve(root, ".env") });
}

/**
 * 阶段4：Capacitor 配置
 *
 * APK 内通过 WebView 加载你的 Next 站点（含 /api 路由），需先把应用部署到公网或可访问地址，
 * 再在同步前设置环境变量 CAPACITOR_SERVER_URL（见 package.json 脚本 cap:sync）。
 *
 * 本地真机调试（电脑与手机同一 WiFi）：可设为 http://你的电脑IP:3000 ，并在 android 中允许明文流量。
 */
const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: "com.myaiassistant.app",
  appName: "AI个人事务助理",
  webDir: "capacitor-www",
  ...(serverUrl
    ? {
        server: {
          url: serverUrl,
          androidScheme: "https",
          cleartext: serverUrl.startsWith("http://"),
        },
      }
    : {}),
  android: {
    allowMixedContent: true,
  },
};

export default config;
