# Frontend (monorepo `pnpm`)

## Cài đặt

```bash
cd frontend && pnpm install
```

CI / reviewer trên môi trường không có SDK local: tạm đổi `@metanodejs/fiai-sdk` sang `^2.1.1` trong các `package.json` (không commit), hoặc dùng `FIAI_SDK_PATH` khi dev.

## SDK ví Meta (`@metanodejs/fiai-sdk`)

Trên máy phát triển, **mọi** `package.json` trong `frontend/` khai báo SDK local (tiền tố `file:` để pnpm link đúng):

`file:/Users/lekhaihoan/Documents/CONG_TY/metanode-finsdk/packages/fiai-sdk`

`pnpm lint` chạy `scripts/check-deps.mjs` — chỉ cho phép đường dẫn local với gói trên; mọi dependency khác phải dùng semver npm.

Tùy chọn khi dev (alias Vite, không sửa `package.json`):

```bash
FIAI_SDK_PATH=/đường/tới/metanode-finsdk/packages/fiai-sdk pnpm --filter platform dev
```

Cấu hình trong `apps/platform/vite.config.ts` và `apps/platform-v2/vite.config.ts`.

## Đồng bộ contract → frontend

Sau `make build` hoặc khi đổi Solidity:

```bash
make sync-frontend
# hoặc: cd frontend && pnpm sync-contracts
```

(`make abi` → `gen-contracts.mjs` → build `@meta-platform/chain`.)

## Chạy app

```bash
cd frontend
pnpm --filter platform dev      # http://localhost:5173/platform/
pnpm --filter platform-v2 dev   # http://localhost:5174/platform-v2/ (mock: VITE_PREVIEW=mock)
pnpm --filter cyber dev         # http://localhost:5175/cyber/ — cần apps/cyber/.env (VITE_BRANCH_DOMAIN)
pnpm --filter station dev       # http://localhost:5176/station/ — cần `apps/station/.env` (`VITE_BRANCH_DOMAIN` giống cyber)
```

Deployments: `deployments/platform-<chainId>.json`. Bổ sung proxy NET / Resource: `deployments/platform-991.local.json` (mẫu `platform-991.local.json.example`).

## Kiểm tra

```bash
cd frontend && pnpm -r build && pnpm lint && pnpm -r test
```

Deployments: `deployments/platform-<chainId>.json` (Vite import từ repo gốc). Overlay: `platform-<chainId>.local.json` (gitignore).