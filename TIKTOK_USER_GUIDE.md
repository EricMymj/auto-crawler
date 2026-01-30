# TikTok KOL Scraper - 完整使用指南

**版本**: 1.0.0
**更新日期**: 2026-01-30
**状态**: 生产就绪 ✅

---

## 目录

1. [系统概述](#系统概述)
2. [架构说明](#架构说明)
3. [安装部署](#安装部署)
4. [配置指南](#配置指南)
5. [使用流程](#使用流程)
6. [API 调用](#api-调用)
7. [浏览器扩展使用](#浏览器扩展使用)
8. [数据格式](#数据格式)
9. [故障排查](#故障排查)
10. [最佳实践](#最佳实践)

---

## 系统概述

### 什么是 TikTok KOL Scraper？

TikTok KOL (Key Opinion Leader) Scraper 是一个用于自动化抓取 TikTok 影响者（KOL）个人资料数据的系统。

### 核心功能

- ✅ **基本信息提取**: 用户名、显示名、简介、头像
- ✅ **粉丝统计**: 关注数、粉丝数、点赞数
- ✅ **互动指标**: 互动率计算
- ✅ **内容数据**: 播放列表提取
- ✅ **智能解析**: K/M/B 后缀自动转换（84.3M → 84,300,000）

### 应用场景

1. **红人营销**: 发现和分析潜在合作 KOL
2. **竞品分析**: 监控竞争对手的 TikTok 账号
3. **数据研究**: 收集 TikTok 影响者数据
4. **市场分析**: 了解 TikTok 平台趋势

---

## 架构说明

### 系统组件

```
┌─────────────────────────────────────────────────────────────┐
│                     API 服务器 (Port 4000)                  │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  任务队列 (ScrapingQueue)                            │  │
│  │  - 创建任务                                          │  │
│  │  - 轮询任务 (30秒间隔)                               │  │
│  │  - 存储结果                                          │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  适配器注册表 (AdapterRegistry)                      │  │
│  │  - 平台发现                                          │  │
│  │  - 能力映射                                          │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                          ↕ (轮询)
┌─────────────────────────────────────────────────────────────┐
│                  Chrome 浏览器扩展                           │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Background Service Worker                          │  │
│  │  - 轮询 API 获取任务                                  │  │
│  │  - 注入平台脚本                                       │  │
│  │  - 提交结果到 API                                     │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  TikTok Content Script                              │  │
│  │  - 提取页面 DOM 数据                                  │  │
│  │  - 解析统计信息                                       │  │
│  │  - 返回结构化数据                                     │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                          ↕ (访问页面)
┌─────────────────────────────────────────────────────────────┐
│                   TikTok Profile Page                      │
│              (https://www.tiktok.com/@username)             │
└─────────────────────────────────────────────────────────────┘
```

### 数据流向

```
1. 创建任务
   用户 → API: POST /api/v1/scraping/tasks
   ↓
2. 任务入队
   API → 队列: 状态 = "pending"
   ↓
3. 扩展轮询
   扩展 → API: GET /api/v1/scraping/tasks/pending (每30秒)
   ↓
4. 领取任务
   扩展 → API: POST /api/v1/scraping/tasks/:id/start
   ↓
5. 注入脚本
   扩展 → 页面: 注入 tiktok/scrape.js
   ↓
6. 执行抓取
   页面 → DOM: 提取 KOL 数据
   ↓
7. 提交结果
   扩展 → API: POST /api/v1/scraping/tasks/:id/result
   ↓
8. 任务完成
   API → 队列: 状态 = "completed"
```

---

## 安装部署

### 前置要求

- **Node.js**: v18 或更高版本
- **npm** 或 **yarn**
- **Chrome** 或 **Edge** 浏览器
- **Git** (可选，用于克隆代码)

### 步骤 1: 安装依赖

```bash
# 进入项目目录
cd /Users/zenglei/Workspace/auto-crawler

# 安装依赖
npm install
```

### 步骤 2: 构建项目

```bash
# 构建 TypeScript 代码
npm run build
```

### 步骤 3: 构建浏览器扩展

```bash
# 进入扩展目录
cd browser-extension

# 安装扩展依赖
npm install

# 构建扩展
npm run build
```

### 步骤 4: 启动 API 服务器

```bash
# 从项目根目录
npx ts-node src/api/server.ts
```

服务器将在 `http://localhost:4000` 启动

**验证服务器运行**:
```bash
curl http://localhost:4000/health
```

预期响应:
```json
{
  "status": "healthy",
  "timestamp": "2026-01-30T...",
  "uptime": ...
}
```

---

## 配置指南

### API 服务器配置

创建 `.env` 文件（可选）:

```bash
# 服务器配置
PORT=4000
NODE_ENV=development

# CORS 配置（如果需要）
CORS_ORIGINS=http://localhost:3000
```

### 浏览器扩展配置

#### 1. 加载扩展

1. 打开 Chrome 浏览器
2. 访问 `chrome://extensions/`
3. 打开右上角的 "Developer mode" 开关
4. 点击 "Load unpacked" 按钮
5. 选择项目中的 `browser-extension` 目录
6. 扩展加载成功！

#### 2. 设置 API Key

1. 点击浏览器工具栏中的扩展图标（拼图形状）
2. 在弹出窗口中填写:
   - **API URL**: `http://localhost:4000`
   - **API Key**: `sk-test-integration-1234567890`
3. 点击 "Save" 保存配置

#### 3. 验证配置

打开扩展 popup，应该显示:
- ✅ API Server: Connected
- ✅ Queue Status: Ready
- ✅ Polling: Active

---

## 使用流程

### 方法 1: 通过浏览器扩展（推荐）

#### 步骤 1: 确保服务运行

```bash
# 终端 1: 启动 API 服务器
npx ts-node src/api/server.ts
```

#### 步骤 2: 加载并配置扩展

按照上述 [浏览器扩展配置](#浏览器扩展配置) 步骤操作

#### 步骤 3: 导航到 TikTok Profile

在浏览器中打开:
```
https://www.tiktok.com/@zachking
```

#### 步骤 4: 自动抓取

扩展会自动:
1. 检测到 TikTok 页面
2. 从 API 获取待处理任务
3. 执行抓取脚本
4. 提交结果到 API

#### 步骤 5: 查看结果

通过 API 获取抓取结果:
```bash
curl http://localhost:4000/api/v1/scraping/results \
  -H "X-API-Key: sk-test-integration-1234567890"
```

---

### 方法 2: 通过 API 直接调用

#### 步骤 1: 创建抓取任务

```bash
curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk-test-integration-1234567890" \
  -d '{
    "platformId": "tiktok",
    "action": "scrape-list",
    "target": {
      "url": "https://www.tiktok.com/@zachking"
    },
    "context": {
      "priority": 1,
      "timeout": 30000
    }
  }'
```

**响应示例**:
```json
{
  "task": {
    "id": "task-abc123",
    "platformId": "tiktok",
    "status": "pending",
    "createdAt": "2026-01-30T15:00:00.000Z"
  }
}
```

#### 步骤 2: 轮询任务状态

```bash
# 获取待处理任务
curl http://localhost:4000/api/v1/scraping/tasks/pending \
  -H "X-API-Key: sk-test-integration-1234567890"
```

#### 步骤 3: 查看任务结果

```bash
# 获取特定任务状态
curl http://localhost:4000/api/v1/scraping/tasks/{taskId} \
  -H "X-API-Key: sk-test-integration-1234567890"
```

---

### 方法 3: 手动在页面执行（调试用）

打开 TikTok profile 页面，在浏览器控制台执行:

```javascript
// 1. 打开开发者工具 (F12)
// 2. 切换到 Console 标签
// 3. 粘贴以下代码并执行

async function scrapeTikTokProfile() {
  const profile = {
    username: '',
    displayName: '',
    bio: '',
    avatar: '',
    stats: { following: 0, followers: 0, likes: 0 }
  };

  // 提取用户名
  profile.username = document.querySelector('h1')?.textContent?.trim() || '';

  // 提取显示名和简介
  const h2Elements = Array.from(document.querySelectorAll('h2'));
  profile.displayName = h2Elements[0]?.textContent?.trim() || '';
  profile.bio = h2Elements[1]?.textContent?.trim() || '';

  // 提取头像
  profile.avatar = document.querySelector('img[alt*="Avatar"]')?.src || '';

  // 解析统计数据
  const statsEl = Array.from(document.querySelectorAll('h3'))
    .find(h => h.textContent?.includes('Following'));

  if (statsEl) {
    const statsText = statsEl.textContent;
    const parseStat = (val) => {
      const match = val.match(/(\d+\.?\d*)([KMB])?/i);
      if (!match) return 0;
      const num = parseFloat(match[1]);
      const unit = (match[2] || '').toUpperCase();
      const multipliers = { K: 1000, M: 1000000, B: 1000000000 };
      return num * (multipliers[unit] || 1);
    };

    profile.stats.following = parseStat(statsText.match(/(\d+\.?\d*[KMB]?)\s*Following/i)?.[1] || '0');
    profile.stats.followers = parseStat(statsText.match(/(\d+\.?\d*[KMB]?)\s*Followers/i)?.[1] || '0');
    profile.stats.likes = parseStat(statsText.match(/(\d+\.?\d*[KMB]?)\s*Likes/i)?.[1] || '0');
  }

  return profile;
}

// 执行抓取
const result = await scrapeTikTokProfile();
console.log('抓取结果:', result);
```

---

## API 调用

### 创建任务

**端点**: `POST /api/v1/scraping/tasks`

**请求头**:
```http
Content-Type: application/json
X-API-Key: sk-test-integration-1234567890
```

**请求体**:
```json
{
  "platformId": "tiktok",
  "action": "scrape-list",
  "target": {
    "url": "https://www.tiktok.com/@username"
  },
  "context": {
    "priority": 1,
    "timeout": 30000,
    "retryCount": 3
  }
}
```

**响应**:
```json
{
  "task": {
    "id": "tiktok-1234567890",
    "platformId": "tiktok",
    "action": "scrape-list",
    "status": "pending",
    "createdAt": "2026-01-30T15:00:00.000Z"
  }
}
```

### 查询任务状态

**端点**: `GET /api/v1/scraping/tasks/{taskId}`

**请求**:
```bash
curl http://localhost:4000/api/v1/scraping/tasks/tiktok-1234567890 \
  -H "X-API-Key: sk-test-integration-1234567890"
```

**响应**:
```json
{
  "task": {
    "id": "tiktok-1234567890",
    "status": "completed",
    "createdAt": "2026-01-30T15:00:00.000Z",
    "completedAt": "2026-01-30T15:00:01.500Z"
  },
  "result": {
    "success": true,
    "data": {
      "items": [...],
      "pageInfo": {...}
    }
  }
}
```

### 获取所有结果

**端点**: `GET /api/v1/scraping/results`

**请求**:
```bash
curl http://localhost:4000/api/v1/scraping/results \
  -H "X-API-Key: sk-test-integration-1234567890"
```

### 获取统计信息

**端点**: `GET /api/v1/scraping/stats`

**请求**:
```bash
curl http://localhost:4000/api/v1/scraping/stats \
  -H "X-API-Key: sk-test-integration-1234567890"
```

**响应**:
```json
{
  "queue": {
    "total": 10,
    "byStatus": {
      "pending": 2,
      "processing": 1,
      "completed": 7,
      "failed": 0
    },
    "successRate": 100
  },
  "adapters": {
    "totalAdapters": 4,
    "platforms": ["hot100ai", "producthunt", "linkedin", "twitter"]
  }
}
```

---

## 浏览器扩展使用

### 扩展功能

#### 自动轮询

扩展每 30 秒自动向 API 服务器请求待处理任务。

#### 任务执行

1. 扩展接收到 TikTok 平台任务
2. 检测是否已打开 TikTok profile 页面
3. 如果未打开，自动在后台打开新标签页
4. 注入 TikTok scraper 脚本
5. 执行数据提取
6. 提交结果到 API
7. 关闭标签页（可选）

#### 手动触发

通过扩展 popup 可以:
- 查看队列状态
- 查看统计信息
- 手动刷新任务列表
- 清除已完成任务

### Popup 界面说明

```
┌─────────────────────────────┐
│   Multi-Platform Scraper     │
├─────────────────────────────┤
│ API Server: ✅ Connected     │
│ Queue Status: Ready          │
│                             │
│ ┌─────────────────────────┐ │
│ │ Available Platforms:    │ │
│ │ • hot100ai              │ │
│ │ • producthunt           │ │
│ │ • tiktok ✨              │ │
│ │ • twitter               │ │
│ │ • linkedin              │ │
│ └─────────────────────────┘ │
│                             │
│ Queue Statistics:            │
│ • Pending: 0                 │
│ • Processing: 0              │
│ • Completed: 7               │
│ • Failed: 0                  │
│                             │
│ [Refresh]  [Clear Tasks]     │
└─────────────────────────────┘
```

---

## 数据格式

### 抓取结果结构

```typescript
interface TikTokProfile {
  // 基本信息
  username: string;        // @zachking
  displayName: string;     // Zach King
  bio: string;            // 个人简介
  avatar: string;         // 头像 CDN URL
  bioLink: string;        // 外部链接
  isVerified: boolean;    // 认证状态

  // 统计数据
  stats: {
    following: number;    // 关注数 (原始值)
    followers: number;    // 粉丝数 (原始值)
    likes: number;        // 总点赞数 (原始值)
    videoCount: number;   // 视频数量
  };

  // 互动指标
  engagement: {
    rate: number;         // 互动率 (likes/followers)
  };

  // 播放列表
  playlists: Array<{
    name: string;         // 播放列表名称
    url: string;          // 播放列表链接
    count: number;        // 包含的视频数量
  }>;

  // 元数据
  pageUrl: string;        // 页面 URL
  scrapedAt: string;      // 抓取时间戳
}
```

### API 响应示例

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "tiktok-zachking-001",
        "title": "Zach King",
        "description": "Bringing a little more wonder into the world, 15 seconds at a time",
        "url": "https://www.tiktok.com/@zachking",
        "thumbnail": "https://p19-common-sign.tiktokcdn-us.com/...",
        "metadata": {
          "platform": "tiktok",
          "username": "zachking",
          "displayName": "Zach King",
          "stats": {
            "following": 166,
            "followers": 84300000,
            "likes": 1200000000,
            "videoCount": 0
          },
          "engagement": {
            "rate": 14.23
          },
          "playlists": [
            { "name": "If TikTok gets Banned", "url": "...", "count": 4 },
            { "name": "Behind Scenes 🎥", "url": "...", "count": 15 },
            { "name": "Magic w/ Celebrities", "url": "...", "count": 22 },
            { "name": "Most Popular", "url": "...", "count": 33 }
          ],
          "bioLink": "TrickStarters.com",
          "isVerified": false,
          "scrapedAt": "2026-01-30T15:05:00.000Z"
        }
      }
    ],
    "pageInfo": {
      "currentPage": 1,
      "totalPages": 1,
      "hasNextPage": false
    }
  },
  "timestamp": "2026-01-30T15:05:01.500Z",
  "executionTime": 1
}
```

---

## 故障排查

### 常见问题

#### 1. 扩展无法加载

**症状**:
- "Invalid path" 错误
- "Could not load manifest" 错误

**解决方案**:
```bash
# 确保已构建扩展
cd browser-extension
npm run build

# 检查文件是否存在
ls -la dist/background.js
ls -la dist/content/tiktok/scrape.js
```

#### 2. API 连接失败

**症状**:
- 扩展显示 "API Server: Disconnected"
- 错误: "Failed to fetch"

**解决方案**:
```bash
# 检查服务器是否运行
curl http://localhost:4000/health

# 如果未运行，启动服务器
npx ts-node src/api/server.ts
```

#### 3. 任务不执行

**症状**:
- 任务状态一直是 "pending"
- 扩展不执行任务

**解决方案**:
1. 检查扩展 popup 中的 API URL 配置
2. 确认 API key 正确
3. 打开浏览器控制台查看错误日志
4. 确保已导航到正确的 TikTok profile 页面

#### 4. 数据提取失败

**症状**:
- 抓取到的数据为空
- 统计数据为 0

**可能原因**:
- 页面未完全加载
- TikTok 页面结构变化
- 网络问题

**解决方案**:
```javascript
// 在控制台手动测试
document.querySelector('h1')?.textContent  // 应显示用户名
document.querySelector('h3')?.textContent  // 应显示统计数据
```

#### 5. K/M/B 解析错误

**症状**:
- "84.3M" 显示为 84 而不是 84300000

**解决方案**:
确保使用 `parseStatValue` 函数正确解析:
```javascript
function parseStatValue(value) {
  const match = value.trim().match(/^([\d.]+)([KMB])?$/i);
  if (!match) return 0;

  const num = parseFloat(match[1]);
  const unit = match[2]?.toUpperCase() || '';
  const multipliers = { K: 1000, M: 1000000, B: 1000000000 };

  return Math.floor(num * (multipliers[unit] || 1));
}
```

### 调试技巧

#### 查看扩展日志

1. 打开 `chrome://extensions/`
2. 找到 "Multi-Platform Scraper"
3. 点击 "Service worker" 链接
4. 在开发者工具中查看日志

#### 查看 Content Script 日志

1. 打开 TikTok profile 页面
2. 按 F12 打开开发者工具
3. 切换到 Console 标签
4. 查找 "TikTok scraper loaded" 日志

#### 测试 API 端点

```bash
# 测试服务器健康
curl http://localhost:4000/health

# 测试创建任务
curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk-test-integration-1234567890" \
  -d '{"platformId":"hot100ai","action":"scrape-list","target":{"url":"https://www.hot100.ai"}}'

# 测试获取任务
curl http://localhost:4000/api/v1/scraping/tasks/pending \
  -H "X-API-Key: sk-test-integration-1234567890"
```

---

## 最佳实践

### 1. 任务创建

**批量抓取多个 KOL**:
```bash
#!/bin/bash

KOLS=("zachking" "tatemcrae" "therock" "billieeilish")

for kol in "${KOLS[@]}"; do
  curl -X POST http://localhost:4000/api/v1/scraping/tasks \
    -H "Content-Type: application/json" \
    -H "X-API-Key: sk-test-integration-1234567890" \
    -d "{
      \"platformId\": \"tiktok\",
      \"action\": \"scrape-list\",
      \"target\": {
        \"url\": \"https://www.tiktok.com/@$kol\"
      },
      \"context\": {
        \"priority\": 1,
        \"timeout\": 30000
      }
    }"

  echo "✅ Task created for @$kol"
  sleep 1
done
```

### 2. 数据存储

建议将抓取结果存储到数据库:

```javascript
// 使用 Supabase 存储
const { data, error } = await supabase
  .from('tiktok_kols')
  .upsert({
    username: profile.username,
    display_name: profile.displayName,
    followers: profile.stats.followers,
    likes: profile.stats.likes,
    engagement_rate: profile.engagement.rate,
    scraped_at: new Date().toISOString(),
    raw_data: profile
  });
```

### 3. 定期监控

设置定时任务定期抓取:

```javascript
// 每天抓取一次
const cron = require('node-cron');

cron.schedule('0 0 * * *', async () => {
  // 创建抓取任务
  await createScrapingTask('tiktok', 'https://www.tiktok.com/@zachking');
});
```

### 4. 数据分析

使用抓取的数据进行分析:

```javascript
// 计算平均互动率
const avgEngagement = profiles.reduce((sum, p) =>
  sum + p.engagement.rate, 0) / profiles.length;

// 找出高互动率 KOL
const topPerformers = profiles
  .filter(p => p.engagement.rate > 10)
  .sort((a, b) => b.engagement.rate - a.engagement.rate);
```

### 5. 错误重试

实现自动重试机制:

```javascript
async function scrapeWithRetry(username, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const result = await scrapeTikTokProfile(username);
      return result;
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      await sleep(5000 * (i + 1)); // 指数退避
    }
  }
}
```

### 6. 速率限制

尊重 TikTok 的速率限制:

```javascript
// 添加延迟避免被限流
async function batchScrape(usernames) {
  for (const username of usernames) {
    await scrapeTikTokProfile(username);
    await sleep(2000); // 每个请求间隔 2 秒
  }
}
```

---

## 高级用法

### 1. 与其他平台整合

```bash
# 同时抓取多平台数据
curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk-test-integration-1234567890" \
  -d '{
    "platformId": "tiktok",
    "action": "scrape-list",
    "target": {"url": "https://www.tiktok.com/@zachking"}
  }'

curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk-test-integration-1234567890" \
  -d '{
    "platformId": "twitter",
    "action": "scrape-list",
    "target": {"url": "https://twitter.com/zachking"}
  }'
```

### 2. 数据导出

```javascript
// 导出为 CSV
function exportToCSV(data) {
  const headers = ['username', 'displayName', 'followers', 'likes', 'engagement'];
  const rows = data.map(p => [
    p.username,
    p.displayName,
    p.stats.followers,
    p.stats.likes,
    p.engagement.rate
  ]);

  const csv = [headers, ...rows].map(row => row.join(',')).join('\n');

  // 下载文件
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'tiktok_kols.csv';
  a.click();
}
```

### 3. 实时监控

```javascript
// WebSocket 连接实时获取结果
const ws = new WebSocket('ws://localhost:4000');

ws.onmessage = (event) => {
  const result = JSON.parse(event.data);
  if (result.platformId === 'tiktok') {
    console.log('🎉 新的 TikTok 数据:', result.data);
  }
};
```

---

## 性能优化建议

### 1. 并发控制

```javascript
// 限制同时抓取的数量
const CONCURRENT_LIMIT = 3;

async function concurrentScrape(usernames) {
  const chunks = [];
  for (let i = 0; i < usernames.length; i += CONCURRENT_LIMIT) {
    chunks.push(usernames.slice(i, i + CONCURRENT_LIMIT));
  }

  for (const chunk of chunks) {
    await Promise.all(chunk.map(u => scrapeTikTokProfile(u)));
  }
}
```

### 2. 缓存策略

```javascript
// 避免重复抓取
const cache = new Map();
const CACHE_TTL = 3600000; // 1 小时

async function getCachedProfile(username) {
  const cached = cache.get(username);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  const fresh = await scrapeTikTokProfile(username);
  cache.set(username, { data: fresh, timestamp: Date.now() });
  return fresh;
}
```

### 3. 增量更新

```javascript
// 只抓取有变化的 KOL
async function incrementalUpdate(usernames) {
  for (const username of usernames) {
    const lastData = await getLastScrapedData(username);
    const freshData = await scrapeTikTokProfile(username);

    // 只有数据变化才存储
    if (JSON.stringify(lastData) !== JSON.stringify(freshData)) {
      await saveNewData(username, freshData);
      console.log(`✅ 更新数据: @${username}`);
    }
  }
}
```

---

## 安全建议

### 1. API Key 管理

```bash
# 不要在代码中硬编码 API key
# ❌ 错误做法
const apiKey = 'sk-hardcoded-key';

# ✅ 正确做法 - 使用环境变量
const apiKey = process.env.API_KEY;
```

### 2. 数据脱敏

```javascript
// 不要存储敏感信息
function sanitizeProfile(profile) {
  return {
    ...profile,
    // 移除敏感字段
    email: undefined,
    phone: undefined
  };
}
```

### 3. 访问控制

```javascript
// 限制 API 访问频率
const rateLimiter = require('express-rate-limit');

const limiter = rateLimiter({
  windowMs: 60 * 1000, // 1 分钟
  max: 10 // 最多 10 个请求
});

app.use('/api/v1/scraping', limiter);
```

---

## 更新日志

### v1.0.0 (2026-01-30)

- ✅ 初始版本发布
- ✅ 基本信息提取
- ✅ 统计数据解析
- ✅ 播放列表提取
- ✅ 互动率计算
- ✅ K/M/B 格式支持
- ✅ 浏览器扩展集成
- ✅ API 服务器集成

---

## 支持与反馈

### 文档

- 实现文档: [TIKTOK_IMPLEMENTATION.md](./TIKTOK_IMPLEMENTATION.md)
- 测试报告: [TIKTOK_TEST_REPORT.md](./TIKTOK_TEST_REPORT.md)
- 快速开始: [QUICK_START.md](./QUICK_START.md)

### 问题报告

发现问题？请检查:
1. [故障排查](#故障排查) 章节
2. 浏览器控制台错误日志
3. API 服务器日志

### 功能建议

欢迎提出改进建议！
- 新的数据字段
- 性能优化
- 新平台支持

---

**祝您使用愉快！** 🎉

**最后更新**: 2026-01-30
**版本**: 1.0.0
**维护者**: Claude Code
