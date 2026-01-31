# 浏览器扩展 Service Worker 故障排除指南

## 错误信息

```
Service worker registration failed. Status code: 3
```

## 可能的原因和解决方案

### 1. 扩展加载路径不正确

**问题**: Chrome 加载扩展时路径不正确

**解决方案**:

1. 打开 Chrome，导航到 `chrome://extensions/`
2. 确保右上角 **"开发者模式"** 已打开
3. 点击 **"加载已解压的扩展程序"**
4. **重要**: 选择 `/Users/zenglei/Workspace/auto-crawler/browser-extension` 目录
   - ❌ 不要选择 `browser-extension/dist`
   - ❌ 不要选择 `browser-extension/src`
   - ✅ 应该选择 `browser-extension` 根目录

5. 检查扩展卡片上的文件路径，应该显示：
   ```
   /Users/zenglei/Workspace/auto-crawler/browser-extension
   ```

---

### 2. 编译文件缺失

**问题**: `dist/background.js` 文件不存在或编译失败

**检查步骤**:

```bash
# 1. 检查文件是否存在
ls -la /Users/zenglei/Workspace/auto-crawler/browser-extension/dist/background.js

# 2. 如果不存在，重新编译
cd /Users/zenglei/Workspace/auto-crawler/browser-extension
npm run build

# 3. 验证编译后的文件
ls -la dist/
```

**预期输出**:
```
-rw-r--r--@ 1 zenglei  staff  13072 30 Jan 22:36 background.js
-rw-r--r--@  1 zenglei  staff  10699 30 Jan 22:36 background.js.map
```

---

### 3. Chrome 扩展缓存问题

**问题**: Chrome 缓存了旧版本的扩展文件

**解决方案**:

1. 在 `chrome://extensions/` 页面
2. 找到 "Multi-Platform Scraper" 扩展
3. 点击 **清除缓存** 按钮
4. 点击 **重新加载** 图标（刷新按钮）
5. 如果还不行，点击 **移除**，然后重新加载扩展

---

### 4. manifest.json 路径配置错误

**检查 manifest.json**:

文件位置: `/Users/zenglei/Workspace/auto-crawler/browser-extension/manifest.json`

**确认以下配置正确**:

```json
{
  "manifest_version": 3,
  "background": {
    "service_worker": "dist/background.js",
    "type": "module"
  }
}
```

**注意**:
- 路径是相对于扩展根目录的
- `dist/background.js` 是正确的相对路径

---

### 5. TypeScript 编译错误

**检查编译错误**:

```bash
cd /Users/zenglei/Workspace/auto-crawler/browser-extension

# 清理并重新编译
rm -rf dist/
npm run build
```

**查看是否有编译错误**:

```bash
npm run build 2>&1 | grep -i error
```

如果看到错误，请检查：
- TypeScript 类型错误
- 导入路径错误
- 缺少依赖

---

### 6. Service Worker 类型问题

**问题**: `type: "module"` 可能导致问题

**临时解决方案** (用于测试):

修改 `manifest.json`:

```json
{
  "background": {
    "service_worker": "dist/background.js"
  }
}
```

删除 `type: "module"` 行，然后重新加载扩展。

**注意**: 这只是临时测试，如果这样可以工作，说明是 ES 模块加载问题。

---

### 7. 查看 Chrome 扩展错误日志

**步骤**:

1. 打开 `chrome://extensions/`
2. 找到 "Multi-Platform Scraper" 扩展
3. 点击 **"检查视图"** 链接（Service Worker 旁边）
4. 这将打开 Chrome DevTools
5. 查看 **Console** 标签页的错误信息

**常见错误信息**:

- `Failed to load module`: 模块加载失败
- `Unexpected token`: 语法错误
- `Cannot find module`: 找不到模块
- `Network error`: 网络错误

---

### 8. 完整重载步骤

**如果以上都不行，尝试完整重载**:

```bash
# 1. 停止一切，清理
cd /Users/zenglei/Workspace/auto-crawler/browser-extension
rm -rf dist/
npm run build

# 2. 验证文件存在
ls -la dist/background.js

# 3. 在 Chrome 中：
#    - 移除扩展
#    - 关闭 Chrome
#    - 重新打开 Chrome
#    - 加载扩展
```

---

## 快速诊断命令

运行以下命令检查扩展状态：

```bash
# 检查所有必需文件
cd /Users/zenglei/Workspace/auto-crawler/browser-extension

echo "=== 检查文件结构 ==="
ls -la dist/background.js
ls -la dist/lib/api-client.js
ls -la dist/lib/task-queue.js
ls -la manifest.json
ls -la popup.html

echo ""
echo "=== 检查 manifest.json 配置 ==="
grep -A 2 '"background"' manifest.json

echo ""
echo "=== 检查 TypeScript 编译 ==="
npm run build 2>&1 | tail -5
```

---

## 当前状态检查

```bash
# 运行状态检查
cd /Users/zenglei/Workspace/auto-crawler/browser-extension

# 1. 检查 dist 目录
echo "dist 目录:"
ls -lh dist/ | head -10

# 2. 检查 content scripts
echo -e "\ncontent scripts:"
ls -lh dist/content/

# 3. 检查 lib 文件
echo -e "\nlib 文件:"
ls -lh dist/lib/

# 4. 验证 manifest
echo -e "\nmanifest.json:"
cat manifest.json | grep -A 3 background
```

---

## 预期的正常状态

如果一切正常，你应该看到：

```
✅ dist/background.js 存在
✅ dist/lib/api-client.js 存在
✅ dist/lib/task-queue.js 存在
✅ manifest.json 配置正确
✅ npm run build 无错误
✅ Chrome 扩展加载成功
✅ Service Worker 运行中（在 chrome://extensions/ 查看）
```

---

## 如果问题仍然存在

请提供以下信息：

1. **Chrome 扩展错误日志** (chrome://extensions/ → 检查视图 → Console)
2. **文件结构输出**:
   ```bash
   cd /Users/zenglei/Workspace/auto-crawler/browser-extension
   find dist -type f -name "*.js" | head -20
   ```
3. **manifest.json 内容**:
   ```bash
   cat manifest.json
   ```
4. **编译输出**:
   ```bash
   npm run build
   ```

---

## 最新验证

**检查时间**: 2026-01-31

```bash
# 验证编译状态
ls -lh /Users/zenglei/Workspace/auto-crawler/browser-extension/dist/background.js
# -rw-r--r--@ 1 zenglei  staff  13K 30 Jan 22:36 background.js

# 验证文件权限
stat -f "%Sp %N" /Users/zenglei/Workspace/auto-crawler/browser-extension/dist/background.js
# -rw-r--r--  background.js
```

---

**如果按照以上步骤仍然无法解决问题，请运行以下诊断脚本并分享输出**:

```bash
cd /Users/zenglei/Workspace/auto-crawler/browser-extension

echo "=== 扩展诊断信息 ==="
echo "1. 文件结构:"
tree -L 2 dist/ 2>/dev/null || find dist -type d | head -10

echo -e "\n2. 编译时间:"
ls -lh dist/*.js | head -5

echo -e "\n3. manifest.json:"
cat manifest.json | jq .

echo -e "\n4. TypeScript 编译测试:"
npx tsc --noEmit
```
