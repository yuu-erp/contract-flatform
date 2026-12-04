import { cyberEnv } from './env'

/* JSON deployments của chain đang chọn + overlay `.local.json` (gitignore), như platform-v2. Không ném lỗi lúc import:
 * thiếu file thì cổng vào báo lỗi. */

const files = import.meta.glob<{ default: Record<string, unknown> }>('../../../../../deployments/platform-*.json', {
  eager: true,
})

function pick(suffix: string): Record<string, unknown> | undefined {
  const needle = `platform-${cyberEnv.chainId}${suffix}`
  return Object.entries(files).find(([path]) => path.endsWith(needle))?.[1]?.default
}

const base = pick('.json')

export const deploymentsMissing = base ? null : `Không tìm thấy deployments/platform-${cyberEnv.chainId}.json`

export const cyberDeployments: Record<string, unknown> = { ...(base ?? {}), ...(pick('.local.json') ?? {}) }
