# Cloud-Native Node.js & TypeScript Backend Starter (AWS + Floci)

A production-grade, modular backend template designed for high-velocity full-stack and cloud development. Simulate real AWS services locally using **Floci**, run with **PostgreSQL** and **Redis** via **Docker Compose**, and deploy seamlessly to real **AWS** without modifying application code.

---

## 🌟 Why Use This Template?

* **Zero AWS Costs for Development:** Fully emulates core AWS services locally via Floci.
* **Feature-Based Modular Architecture:** Every feature lives in its own self-contained folder under `src/modules/<feature-name>/` (Controller, Service, Repository, Routes, Types).
* **Cloud-Agnostic / Environment Parity:** Seamlessly switches between local Floci and real AWS (ECS, EKS, Lambda, Aurora) by changing environment variables alone.
* **Pre-wired AWS SDK v3:** S3 (with Pre-signed URLs), SQS (with Dead Letter Queue), SNS (Pub/Sub), DynamoDB, Secrets Manager, and SSM Parameter Store.
* **Automated Cloud Provisioning:** Idempotent scripts automatically provision buckets, queues, topics, and tables on startup.
* **Zero Host Port Collisions:** Pre-configured to avoid collisions with native Windows services (PostgreSQL mapped to `5433`, Floci UI to `4501`).

---

## 🏗️ Architecture & Folder Structure

```
.
├── infra/                          # Cloud & DevOps Infrastructure
│   └── scripts/
│       ├── init-resources.ts       # Idempotent AWS resource provisioning
│       ├── verify-floci.ts         # Automated audit of all 11 AWS services
│       └── verify-infrastructure.ts# Container health verification probe
│
├── src/
│   ├── config/                     # Typed configuration & validation
│   │   ├── env.ts                  # Zod environment schema
│   │   └── aws.config.ts           # Dynamic AWS endpoint & credential factory
│   │
│   ├── infrastructure/             # Shared external service clients
│   │   ├── aws/                    # Low-level AWS SDK v3 singletons (S3, SQS, SNS, etc.)
│   │   ├── database/               # PostgreSQL connection pool (db.ts)
│   │   └── cache/                  # Redis connection client (redis.client.ts)
│   │
│   ├── modules/                    # FEATURE-BASED MODULES (Your business code goes here)
│   │   ├── documents/              # Reference module: Document upload & S3 storage
│   │   │   ├── document.controller.ts
│   │   │   ├── document.service.ts
│   │   │   ├── document.repository.ts
│   │   │   ├── document.routes.ts
│   │   │   └── document.types.ts
│   │   │
│   │   ├── system/                 # System health check module
│   │   │   └── health.controller.ts
│   │   │
│   │   └── index.ts                # Central router mounting all modules into /api/v1
│   │
│   ├── middleware/                 # Shared Express middlewares (error handling, logging)
│   │   ├── error-handler.ts
│   │   └── request-logger.ts
│   │
│   ├── app.ts                      # Lean Express setup (~20 lines)
│   └── server.ts                   # Bootstraps database tables, cloud resources & starts server
│
├── data/                           # Floci persistent storage volume (gitignored)
├── docker-compose.yml              # Floci, Floci UI, PostgreSQL, Redis
├── .env.example                    # Reference environment variables
├── .env.production.example         # Production AWS environment template
├── package.json
└── tsconfig.json
```

---

## 🚀 3-Minute Quickstart

### 1. Clone the repository (or click "Use this template" on GitHub)
```bash
git clone https://github.com/Harshit107/aws-backend-template.git my-backend-project
cd my-backend-project
```

### 2. Configure environment
```bash
cp .env.example .env.development
```

### 3. Start local infrastructure
```bash
docker compose up -d
```
> Starts Floci (port `4566`), Floci UI (port `4501`), PostgreSQL 16 (port `5433`), and Redis 7 (port `6379`).

### 4. Install dependencies and run development server
```bash
yarn install
yarn dev
```
> Automatically verifies database tables, provisions AWS resources in Floci, and boots the API server with live reload.

---

## 🌐 Local Service Endpoints

| Service | Local URL | Description |
| :--- | :--- | :--- |
| **API Server** | `http://localhost:3000/api/v1` | Express REST API |
| **System Health Check** | `http://localhost:3000/health` | Live deep probe (PostgreSQL, Redis, Floci) |
| **Floci AWS Web Console** | `http://localhost:4501` | Web UI to inspect S3 buckets, SQS queues, DynamoDB tables |
| **Floci Core API** | `http://localhost:4566` | Local AWS endpoint |
| **PostgreSQL 16** | `localhost:5433` (`clouddoc`) | Relational database (default pass: `postgrespassword`) |
| **Redis 7** | `localhost:6379` | In-memory cache & pub/sub |

---

## 🛠️ How to Add a New Feature Module

To add a new feature (for example: **Orders**):

1. **Create the module directory:**
   ```
   src/modules/orders/
   ├── order.types.ts
   ├── order.repository.ts
   ├── order.service.ts
   ├── order.controller.ts
   └── order.routes.ts
   ```

2. **Register it in `src/modules/index.ts`:**
   ```typescript
   import { orderRoutes } from './orders/order.routes';

   modulesRouter.use('/orders', orderRoutes);
   ```

That is it! Your new feature is instantly available at `/api/v1/orders`.

---

## 🧪 Verification & Utility Scripts

```bash
# Verify all Docker containers (Floci, PostgreSQL, Redis)
yarn verify:infra

# Run an active lifecycle audit across 11 AWS services in Floci
yarn verify:floci

# Re-run idempotent AWS resource creation manually
yarn init:aws

# Type-check TypeScript codebase
yarn build
```

---

## ☁️ Deploying to Production (Real AWS)

To deploy to real AWS (ECS Fargate, EKS, EC2, or Lambda):

1. **Use IAM Roles (No static keys):** Omit `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. The AWS SDK v3 automatically discovers temporary credentials via the ECS Task Role or EKS IRSA token file.
2. **Leave `AWS_ENDPOINT_URL` blank:** The SDK will automatically connect to native AWS regional endpoints (`https://s3.us-east-1.amazonaws.com`, etc.).
3. **Set `AWS_S3_FORCE_PATH_STYLE=false`:** Uses production Virtual-Hosted bucket addressing.
4. **Point database & cache:** Set `DB_HOST` to your Amazon Aurora PostgreSQL endpoint and `REDIS_HOST` to your Amazon ElastiCache cluster.

Refer to `.env.production.example` for the production configuration template.

---

## 📄 License
MIT
