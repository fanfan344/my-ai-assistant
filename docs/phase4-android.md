# 阶段4：Capacitor Android APK 与本地通知

本应用使用 **Next.js 服务端 API**（`/api/*`），无法把整个站点纯静态打进 APK。因此采用 **Capacitor WebView 加载你已部署的站点地址**（与支付宝类 Hybrid 应用相同思路）。

## 1. 环境准备

- 安装 **Node.js**（已有）。
- 安装 **Android Studio**（含 Android SDK、JDK）。
- 将 Next 应用部署到公网（推荐 **Vercel** / 自有服务器），得到根地址，例如：`https://my-ai-assistant.vercel.app`  
  - 部署时需把 `.env.local` 里的密钥配置到托管平台的环境变量中。

## 2. 配置 Capacitor 要打开的地址

在项目根目录 `my-ai-assistant` 下：

1. 在 `.env.local` 中增加一行（`capacitor.config.ts` 会在执行 `npm run cap:sync` 时自动读取该文件）：

   ```bash
   CAPACITOR_SERVER_URL=https://你的部署域名
   ```

2. **局域网真机调试**（电脑 `npm run start` 跑在 3000 端口时）：

   ```bash
   CAPACITOR_SERVER_URL=http://你的电脑局域网IP:3000
   ```

   `capacitor.config.ts` 会在 `http://` 时开启 `cleartext`；`AndroidManifest` 已允许明文流量便于调试。

3. 同步到原生工程：

   ```bash
   npm run cap:sync
   ```

   若未设置 `CAPACITOR_SERVER_URL`，APK 只会加载本地 `capacitor-www/index.html` 提示页，**无法使用完整功能**。

## 3. 本地通知（F4）

- 已在 React 根布局挂载 `components/CapacitorNativeInit.tsx`：仅在 **原生壳** 内运行，约 **1.5 秒** 后弹出系统通知：**「欢迎使用」** / **「AI 个人事务助理已成功启动」**。
- 首次会请求通知权限，请在系统弹窗中允许。

## 4. 生成 APK（Debug 包）

在 `my-ai-assistant` 目录：

```bash
npm run android:apk
```

成功后 APK 路径一般为：

`android/app/build/outputs/apk/debug/app-debug.apk`

将文件拷到手机安装即可（需在手机设置中允许「安装未知来源应用」）。

也可用 Android Studio 打开工程：

```bash
npm run cap:open
```

菜单 **Build → Build Bundle(s) / APK(s) → Build APK(s)**。

## 5. 发布上架（Release）

Debug 包仅供测试。上架需：

- 配置 **release 签名**（Android Studio：Generate Signed Bundle / APK）。
- 按需关闭 `android:usesCleartextTraffic`（仅 HTTPS 时更安全）。

## 6. 常见问题

| 现象 | 处理 |
|------|------|
| 白屏 / 无法加载 | 检查 `CAPACITOR_SERVER_URL` 是否能在手机浏览器直接打开。 |
| 局域网连不上 | 防火墙放行 3000；手机与电脑同一 WiFi；URL 用 `http://IP:3000`。 |
| 没有通知 | 系统设置里打开应用通知权限；Android 13+ 需允许「通知」。 |

## 7. 与产品文档 F4 的关系

产品文档还提到 **待办本地推送**、**相机** 等，当前阶段4交付为：**Capacitor 集成 + 欢迎本地通知 + APK 构建路径**。后续可在同一工程继续加 `@capacitor/push-notifications` 等插件。
