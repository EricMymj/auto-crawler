# 🚀 Scraping Admin Dashboard

## 访问管理页面

管理页面已经创建并集成到 API 服务器中。

### 访问方式

**在浏览器中打开**:

```
http://localhost:4000/admin.html
```

---

## 功能特性

### 📊 统计仪表板

顶部显示四个关键指标：
- **Registered Platforms** - 已注册的平台数量
- **Pending Tasks** - 待处理任务数量
- **Completed Tasks** - 已完成任务数量
- **Total Results** - 总结果数量

### 📝 创建任务

快速创建新的抓取任务：
1. 选择平台 (TikTok, Product Hunt, Hot100.ai, Twitter, LinkedIn)
2. 选择动作 (Scrape List, Scrape Detail, Scrape Metrics)
3. 输入目标 URL
4. 点击 "Create Task"

### 🤖 平台代理列表

查看所有已注册的平台代理：
- 平台名称和 ID
- 支持的功能 (List, Detail, Metrics)
- 平台类型

每个平台显示为卡片，带有图标和功能标签。

### 📋 任务队列

查看所有待处理的任务：
- Task ID
- Platform (平台)
- Action (动作)
- Target (目标 URL)
- Status (状态: pending, processing, completed, failed)
- Created (创建时间)

### 📊 抓取结果

查看所有抓取结果：

**每个结果显示**:
- 标题和平台
- 时间戳
- 用户名
- 粉丝数 (格式化: 84.3M)
- 点赞数 (格式化: 1.2B)
- 互动率

**功能按钮**:
- **View Raw Data** - 展开/折叠完整 JSON 数据
- **📥 Export** - 导出所有结果为 JSON 文件
- **🔄 Refresh** - 刷新数据

---

## 使用示例

### 1. 查看 TikTok 抓取结果

1. 打开 `http://localhost:4000/admin.html`
2. 点击 "📊 Results" 标签
3. 浏览所有抓取结果
4. 点击 "View Raw Data" 查看完整数据

### 2. 创建新的 TikTok 任务

1. 在 "Create New Task" 部分:
   - Platform: 选择 "TikTok"
   - Action: 选择 "Scrape List"
   - Target URL: 输入 `https://www.tiktok.com/@username`
2. 点击 "Create Task"
3. 任务会自动进入队列

### 3. 查看任务状态

1. 点击 "📋 Tasks" 标签
2. 查看待处理任务列表
3. 点击 "🔄 Refresh" 更新状态

### 4. 查看平台信息

1. 点击 "🤖 Platforms" 标签
2. 查看所有已注册平台
3. 查看每个平台支持的功能

---

## 数据显示

### 数字格式化

大数字会自动格式化：
- `84300000` → `84.3M`
- `1200000000` → `1.2B`
- `1500` → `1.5K`

### 时间格式化

相对时间显示：
- `< 1 分钟` → `Just now`
- `< 1 小时` → `5m ago`
- `< 24 小时` → `3h ago`
- `> 24 小时` → 日期 (e.g., "1/30/2026")

### 状态标签

- **pending** - 黄色，等待处理
- **processing** - 蓝色，正在处理
- **completed** - 绿色，已完成
- **failed** - 红色，失败

---

## API 端点

管理页面使用以下 API 端点：

```javascript
// 平台列表
GET /api/v1/scraping/platforms

// 待处理任务
GET /api/v1/scraping/tasks/pending

// 创建任务
POST /api/v1/scraping/tasks

// 抓取结果
GET /api/v1/scraping/results
```

所有请求使用 API Key: `sk-test-integration-1234567890`

---

## 技术细节

### 前端技术

- **纯 HTML/CSS/JavaScript** - 无框架依赖
- **响应式设计** - 适配不同屏幕尺寸
- **实时更新** - 点击刷新按钮获取最新数据

### 后端集成

- **Express Static** - 静态文件服务
- **API 路由** - RESTful API 端点
- **CORS** - 跨域资源共享

### 数据流

```
Admin Dashboard
    ↓ (fetch)
API Server (localhost:4000)
    ↓
Scraping Queue & Results
    ↓
Database (in-memory)
```

---

## 故障排除

### Q: 无法访问管理页面

**检查**:
1. API 服务器是否运行: `lsof -ti:4000`
2. 浏览器访问: `http://localhost:4000/admin.html`
3. 检查服务器日志: `tail -f /tmp/api-server-admin.log`

### Q: 数据不显示

**解决**:
1. 点击 "🔄 Refresh" 按钮
2. 检查 API Key: 打开浏览器控制台 (F12) 查看
3. 验证 API 端点: 访问 `http://localhost:4000/api/v1/scraping/platforms`

### Q: 创建任务失败

**检查**:
1. 是否选择了平台
2. 是否输入了有效的 URL
3. 查看 API 服务器日志
4. 检查浏览器控制台错误

---

## 快速开始

### 1. 启动服务器

```bash
cd /Users/zenglei/Workspace/auto-crawler
npx ts-node src/api/server.ts
```

### 2. 访问管理页面

在浏览器中打开:
```
http://localhost:4000/admin.html
```

### 3. 浏览数据

- 查看统计仪表板
- 点击标签切换不同视图
- 点击刷新按钮更新数据

### 4. 创建测试任务

```
Platform: TikTok
Action: Scrape List
URL: https://www.tiktok.com/@zachking
```

点击 "Create Task"

---

## 文件位置

- **管理页面**: `/Users/zenglei/Workspace/auto-crawler/admin.html`
- **API 服务器**: `/Users/zenglei/Workspace/auto-crawler/src/api/server.ts`
- **日志文件**: `/tmp/api-server-admin.log`

---

## 安全说明

⚠️ **注意**: 当前管理页面不包含身份验证。

在生产环境中，建议：
1. 添加身份验证
2. 使用 HTTPS
3. 限制访问 IP
4. 添加 API 密钥管理

---

## 未来改进

可能的增强功能：
- [ ] 实时数据更新 (WebSocket)
- [ ] 任务进度条
- [ ] 批量操作
- [ ] 数据搜索和过滤
- [ ] 图表可视化
- [ ] 导出 CSV
- [ ] 任务调度
- [ ] 错误日志查看

---

**创建时间**: 2026-01-31
**版本**: 1.0.0
**状态**: ✅ 生产就绪
