# TempShare - 临时文件共享系统

## 一、产品概述

**产品名称**：TempShare（临时快传）

**定位**：一款轻量级、开源的个人临时文件共享与协作工具，提供"有时效、有密码、可管理"的文件中转能力，以及轻量级房间文本聊天与文件列表共享功能。

**核心价值**：

- 无需登录，即可上传文件生成安全分享链接
- 文件与房间具有完整生命周期管理（过期自动清理）
- 轻量级服务器资源占用，适合个人或小团队部署
- 为未来 P2P 实时传输预留架构扩展能力

---

## 二、功能说明（已实现）

### 2.1 前台 - 文件中转模块

| 功能点   | 说明                                     | 状态 |
| ----- | -------------------------------------- | --- |
| 免登录上传 | 用户通过 Web 页面上传文件，支持选择文件、拖拽              | ✅ |
| 上传限制  | 同一 IP 按时间窗口（可配）限制上传次数 / 总大小            | ✅ |
| 过期时间  | 上传者可选择过期时间（单位：分钟/小时/天），默认 1 小时，上限由后台控制 | ✅ |
| 随机密码  | 系统生成短随机密码（如 `a3b9c7`），随链接一起展示            | ✅ |
| 下载页面  | 输入链接 + 密码 → 展示文件信息 → 下载（支持重新上传失败重试）    | ✅ |
| 管理员延长 | 管理员可在后台对任意有效链接延长过期时间                   | ✅ |
| 进度提示  | 上传/下载显示进度（不包含断点续传）               | ✅ |

### 2.2 前台 - 房间模块

| 功能点     | 说明                                  | 状态 |
| ------- | ----------------------------------- | --- |
| 创建/加入房间 | 用户输入密码进入房间（密码可任意，无账号体系）             | ✅ |
| 房间属性    | 自动过期（最后活跃后 TTL 可配，默认 30 分钟）         | ✅ |
| 房间上限    | 后台设置最大房间数量，超出则无法创建新房间               | ✅ |
| 文本聊天    | 纯文本，字数限制（后台可配，默认 2000 字符）           | ✅ |
| 文件列表    | 用户可在房间内上传文件到"房间文件池"，其他成员可下载 | ✅ |
| 文件类型限制  | 后台控制允许的文件扩展名/MIME 类型                | ✅ |
| 实时性     | 聊天消息采用 WebSocket 实时推送，文件列表变更实时刷新    | ✅ |
| 房间自动销毁  | 最后一个用户离开后 10 秒宽限期内无用户加入则自动销毁房间及文件 | ✅ |
| 取消加入    | "加入房间"弹窗支持取消，返回首页                    | ✅ |

### 2.3 后台管理（Web 界面）

| 功能模块   | 说明                                                         | 状态 |
| ------ | ---------------------------------------------------------- | --- |
| 仪表盘     | 展示文件总数、活跃房间数、日志条目数概览                        | ✅ |
| 中转文件管理 | 查看所有上传文件，支持手动删除、延长有效期                | ✅ |
| 房间管理   | 查看活跃房间列表，支持强制解散、查看房间聊天记录                                   | ✅ |
| 审计日志   | 上传/下载日志、房间聊天记录查看                                   | ✅ |
| 存储设置   | 支持本地存储与腾讯云 COS 双模式切换，配置存储路径              | ✅ |
| 系统配置   | 全局规则配置（上传大小、允许文件类型、IP 配额、过期时间等）           | ✅ |
| 修改密码   | 管理员可在后台修改登录密码                                   | ✅ |

---

## 三、技术架构

### 3.1 技术栈

| 层次          | 技术                                | 说明                          |
| ----------- | --------------------------------- | --------------------------- |
| 后端框架        | Node.js + Express                 | 轻量，适合快速开发               |
| 实时通信        | Socket.IO                         | 成熟、易用，用于房间聊天          |
| 数据库         | SQLite + sql.js                   | 纯 WASM 实现，无需原生编译，适合跨平台部署     |
| 文件存储        | 本地目录 + 腾讯云 COS              | 双模式支持，可通过配置切换              |
| 前端模板        | EJS + 原生 JS + CSS               | 简单可控，无需构建工具              |
| 限流防护        | express-rate-limit + 自定义 IP 配额中间件 | 防止滥用                        |
| 定时任务        | node-schedule                     | 清理过期数据                      |

### 3.2 项目结构

```
src/
├── app.js                # 应用入口
├── config/               # 配置管理（环境变量 + 数据库配置）
│   └── index.js
├── routes/
│   ├── transfer.js       # 文件上传/下载路由
│   ├── room.js           # 房间页面路由
│   └── admin.js          # 后台管理路由
├── socket/
│   └── chatHandler.js    # Socket.IO 事件处理（房间聊天、连接管理）
├── middleware/
│   ├── adminAuth.js      # 管理员认证中间件
│   └── ipQuota.js        # IP 限流中间件
├── models/
│   ├── db.js             # 数据库连接
│   ├── uploadFile.js     # 上传文件模型
│   ├── room.js           # 房间模型
│   ├── chat.js           # 聊天消息模型
│   ├── sysConfig.js      # 系统配置模型
│   └── auditLog.js       # 审计日志模型
├── services/
│   ├── cosService.js     # COS 存储服务
│   ├── cleanupService.js # 定时清理服务（含房间销毁逻辑）
│   └── utils.js          # 工具函数
├── views/                # EJS 模板
│   ├── upload.ejs        # 文件上传页
│   ├── download.ejs      # 文件下载页
│   ├── room-create.ejs   # 创建/加入房间页
│   ├── room.ejs          # 房间聊天页
│   └── admin.ejs         # 后台管理页
└── public/               # 静态资源
    ├── css/
    │   ├── style.css     # 全局样式
    │   ├── room.css      # 房间样式
    │   └── admin.css     # 后台样式
    └── js/
        ├── upload.js     # 上传逻辑
        ├── download.js   # 下载逻辑
        ├── room.js       # 房间客户端逻辑
        ├── room-create.js # 房间创建/加入逻辑
        └── admin.js      # 后台管理逻辑
```

### 3.3 核心流程

1. **文件上传中转**  
   用户访问 `/upload` → 上传到临时目录 → 校验 IP 配额 → 存储（本地/COS）→ 生成记录到 SQLite → 返回下载链接 + 密码

2. **文件下载**  
   用户访问 `/download/{id}` → 输入密码验证 → 从存储获取文件 → 记录审计日志

3. **房间聊天**  
   用户进入房间（密码验证）→ Socket.IO 加入房间 → 消息广播 → 消息存入 SQLite

4. **房间生命周期**  
   用户加入房间 → 连接数+1 → 用户离开 → 连接数-1 → 10秒宽限期无新用户加入 → 销毁房间及关联文件

---

## 四、数据库设计

### 4.1 表结构

#### `upload_files` - 上传文件表
| 字段名 | 类型 | 说明 |
| --- | --- | --- |
| id | TEXT | 主键，文件唯一标识 |
| file_name | TEXT | 原始文件名 |
| file_size | INTEGER | 文件大小（字节） |
| file_hash | TEXT | 文件 MD5 哈希 |
| storage_path | TEXT | 本地存储路径或 COS Key |
| storage_type | TEXT | 存储类型：local/cos |
| password | TEXT | 访问密码 |
| ip | TEXT | 上传者 IP |
| expire_at | INTEGER | 过期时间戳 |
| download_count | INTEGER | 下载次数 |
| status | TEXT | 状态：active/deleted |
| created_at | INTEGER | 创建时间戳 |

#### `rooms` - 房间表
| 字段名 | 类型 | 说明 |
| --- | --- | --- |
| id | TEXT | 主键，房间号 |
| name | TEXT | 房间名称 |
| password | TEXT | 房间密码 |
| type | TEXT | 房间类型：chat/p2p_transfer |
| ip | TEXT | 创建者 IP |
| status | TEXT | 状态：active/deleted |
| created_at | INTEGER | 创建时间戳 |
| last_active_at | INTEGER | 最后活跃时间戳 |

#### `room_files` - 房间文件表
| 字段名 | 类型 | 说明 |
| --- | --- | --- |
| id | TEXT | 主键 |
| room_id | TEXT | 关联房间 ID |
| file_name | TEXT | 文件名 |
| file_size | INTEGER | 文件大小 |
| storage_path | TEXT | 存储路径/COS Key |
| storage_type | TEXT | 存储类型 |
| uploaded_by | TEXT | 上传者标识 |
| created_at | INTEGER | 创建时间戳 |

#### `chat_messages` - 聊天消息表
| 字段名 | 类型 | 说明 |
| --- | --- | --- |
| id | INTEGER | 主键，自增 |
| room_id | TEXT | 关联房间 ID |
| user_id | TEXT | 用户标识（Socket ID） |
| username | TEXT | 用户名 |
| content | TEXT | 消息内容 |
| created_at | INTEGER | 创建时间戳 |

#### `sys_config` - 系统配置表
| 字段名 | 类型 | 说明 |
| --- | --- | --- |
| key | TEXT | 配置键（主键） |
| value | TEXT | 配置值 |
| description | TEXT | 配置描述 |
| updated_at | INTEGER | 更新时间戳 |

#### `audit_logs` - 审计日志表
| 字段名 | 类型 | 说明 |
| --- | --- | --- |
| id | INTEGER | 主键，自增 |
| action | TEXT | 操作类型 |
| target_type | TEXT | 目标类型 |
| target_id | TEXT | 目标 ID |
| ip | TEXT | 操作 IP |
| detail | TEXT | 操作详情 |
| result | TEXT | 操作结果 |
| created_at | INTEGER | 创建时间戳 |

### 4.2 定时清理任务

使用 `node-schedule` 每 5 分钟执行：
- 删除过期文件及存储对象
- 删除过期房间及关联数据
- 删除超过保留天数的审计日志

---

## 五、部署与运行

### 5.1 环境要求

- Node.js 20+
- 腾讯云 COS 账号（可选，用于 COS 存储模式）

### 5.2 配置步骤

1. **安装依赖**
   ```bash
   npm install
   ```

2. **配置环境变量**（创建 `.env` 文件）
   ```
   PORT=3000
   HOST=0.0.0.0
   
   # COS 配置（可选）
   COS_SECRET_ID=your-secret-id
   COS_SECRET_KEY=your-secret-key
   COS_BUCKET=your-bucket
   COS_REGION=ap-guangzhou
   
   # 管理员配置
   ADMIN_USERNAME=admin
   ADMIN_PASSWORD=admin123
   ```

3. **初始化数据库**
   ```bash
   npm run init-db
   ```

4. **启动服务**
   ```bash
   npm start
   # 或开发模式（自动重载）
   npm run dev
   ```

### 5.3 访问地址

- 前台：`http://localhost:3000`
- 后台管理：`http://localhost:3000/admin`

---

## 六、存储模式说明

系统支持两种存储模式，可在后台管理页面切换：

### 6.1 本地存储模式
- 文件存储在服务器本地目录
- 无需外部依赖，部署简单
- 适合单机部署或开发环境

### 6.2 COS 存储模式
- 文件存储在腾讯云 COS
- 减轻服务器磁盘压力
- 支持直接生成下载链接（减少服务器流量）
- 需要配置 COS 密钥

---

## 七、安全说明

| 安全措施 | 说明 |
| --- | --- |
| 管理员认证 | HTTP Basic Auth，密码可在后台修改 |
| 文件访问控制 | 随机密码 + 随机 ID，防猜测 |
| SQL 注入防护 | SQLite 参数化查询 |
| XSS 防护 | 用户输入 HTML 转义 |
| IP 限流 | 限制同一 IP 上传次数和大小 |
| 过期自动清理 | 文件、房间自动过期删除 |

---

## 八、扩展预留

系统架构为未来扩展预留了接口：

- **P2P 传输**：房间模型预留 `type` 字段，可扩展 `p2p_transfer` 类型
- **用户标识**：预留 `peer_id` 字段用于 WebRTC 信令
- **验证码**：预留配置开关，可快速集成

---

## 九、更新日志

### v1.0.0（已完成）
- ✅ 文件中转上传/下载功能
- ✅ 房间聊天与文件共享
- ✅ 后台管理系统
- ✅ 本地/COS 双存储支持
- ✅ 房间自动销毁机制
- ✅ 管理员密码修改功能
- ✅ IP 限流防护
- ✅ 定时清理任务