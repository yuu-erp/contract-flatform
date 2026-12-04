import { stationEnv } from './env'

/* JSON deployments của chain đang chọn + overlay `.local.json` (gitignore), như cyber. */

const files = import.meta.glob<{ default: Record<string, unknown> }>('../../../../../deployments/platform-*.json', {
  eager: true,
})

function pick(suffix: string): Record<string, unknown> | undefined {
  const needle = `platform-${stationEnv.chainId}${suffix}`
  return Object.entries(files).find(([path]) => path.endsWith(needle))?.[1]?.default
}

const base = pick('.json')

export const deploymentsMissing = base ? null : `Không tìm thấy deployments/platform-${stationEnv.chainId}.json`

export const stationDeployments: Record<string, unknown> = { ...(base ?? {}), ...(pick('.local.json') ?? {}) }
