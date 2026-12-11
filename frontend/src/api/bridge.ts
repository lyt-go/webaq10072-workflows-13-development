/**
 * 本地数据层的浏览器调试/自动化桥接。
 * 仅把已有的本地服务与 MathML 读阅件领域函数挂到 window.__DESK__，
 * 不引入任何网络请求；手工演示与自动化复核脚本都可以用它核对本地状态。
 */
import * as localService from '@/api/local-service'
import { storageKey } from '@/data/local-store'
import * as mathmlReader from '@/domain/mathml-reader'

export interface DeskBridge {
  storageKey: string
  mathmlReadsKey: string
  localService: typeof localService
  mathmlReader: typeof mathmlReader
}

declare global {
  interface Window {
    __DESK__?: DeskBridge
  }
}

export function installDeskBridge(): void {
  if (typeof window === 'undefined') return
  window.__DESK__ = {
    storageKey: storageKey(),
    mathmlReadsKey: mathmlReader.READS_STORAGE_KEY,
    localService,
    mathmlReader,
  }
}
