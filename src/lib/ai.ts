export const MODEL_ID = 'onnx-community/Qwen2.5-0.5B-Instruct'
export const MODEL_LABEL = 'Qwen2.5-0.5B-Instruct (q4, on-device)'

export type AiDevice = 'webgpu' | 'wasm'

export interface ModelProgress {
  loadedBytes: number
  totalBytes: number
  percent: number
}

export interface ExplainRequest {
  source: string
  facts: string[]
  lang: 'ko' | 'en'
}

export interface ExplainCallbacks {
  onProgress?: (p: ModelProgress) => void
  onToken?: (fullText: string) => void
  onStatus?: (s: 'loading' | 'ready' | 'generating' | 'done') => void
}

interface LoadedModel {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  generator: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tokenizer: any
  device: AiDevice
}

let modelPromise: Promise<LoadedModel> | null = null
let loadedDevice: AiDevice | null = null
let progressListener: ((p: ModelProgress) => void) | null = null
let preferWasm = false

export function getLoadedDevice(): AiDevice | null {
  return loadedDevice
}

export function resetModel(): void {
  modelPromise = null
  loadedDevice = null
}

/** Skip WebGPU from now on (used by the “Retry in CPU mode” button). */
export function forceCpuMode(): void {
  preferWasm = true
  resetModel()
}

export async function detectDevice(): Promise<AiDevice> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter?: () => Promise<unknown> } }).gpu
  if (!gpu?.requestAdapter) return 'wasm'
  try {
    const adapter = await gpu.requestAdapter()
    return adapter ? 'webgpu' : 'wasm'
  } catch {
    return 'wasm'
  }
}

interface RawProgressEvent {
  status?: string
  file?: string
  name?: string
  loaded?: number
  total?: number
}

async function loadModel(onProgress?: (p: ModelProgress) => void, forceDevice?: AiDevice): Promise<LoadedModel> {
  if (modelPromise) return modelPromise
  if (onProgress) progressListener = onProgress
  modelPromise = (async () => {
    const tf = await import('@huggingface/transformers')
    const preferred = forceDevice ?? (preferWasm ? 'wasm' : await detectDevice())
    const files = new Map<string, { loaded: number; total: number }>()
    const handleProgress = (e: RawProgressEvent) => {
      if (!e || typeof e !== 'object') return
      const key = e.file ?? e.name ?? 'model'
      if (e.status === 'progress' || e.status === 'done') {
        const prev = files.get(key) ?? { loaded: 0, total: 0 }
        files.set(key, {
          loaded: typeof e.loaded === 'number' ? e.loaded : prev.loaded,
          total: typeof e.total === 'number' && e.total > 0 ? e.total : prev.total,
        })
        let loadedBytes = 0
        let totalBytes = 0
        for (const f of files.values()) {
          loadedBytes += f.loaded
          totalBytes += f.total
        }
        const percent = totalBytes > 0 ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100)) : 0
        progressListener?.({ loadedBytes, totalBytes, percent })
      }
    }
    const tryLoad = async (device: AiDevice): Promise<LoadedModel> => {
      // q4f16 is the WebGPU-friendly 4-bit build (~483 MB); the CPU path uses q4 (~786 MB).
      const dtype = device === 'webgpu' ? 'q4f16' : 'q4'
      const generator = await tf.pipeline('text-generation', MODEL_ID, {
        device,
        dtype,
        progress_callback: handleProgress,
      })
      const tokenizer = generator.tokenizer
      return { generator, tokenizer, device }
    }
    try {
      const model = await tryLoad(preferred)
      loadedDevice = model.device
      return model
    } catch (err) {
      if (preferred === 'webgpu') {
        files.clear()
        const model = await tryLoad('wasm')
        loadedDevice = model.device
        return model
      }
      throw err
    }
  })()
  try {
    return await modelPromise
  } catch (err) {
    modelPromise = null
    loadedDevice = null
    throw err
  }
}

export function preloadModel(onProgress?: (p: ModelProgress) => void): Promise<{ device: AiDevice }> {
  return loadModel(onProgress).then((m) => ({ device: m.device }))
}

function buildMessages(req: ExplainRequest): { role: 'system' | 'user'; content: string }[] {
  if (req.lang === 'ko') {
    return [
      {
        role: 'system',
        content:
          '당신은 대한민국 공공기관·병원·보험사가 보낸 안내문을 어르신과 이주민도 이해할 수 있게 풀어 주는 다정한 도우미입니다. 반드시 지킬 규칙: (1) 문서에 없는 내용은 지어내지 마세요. (2) 날짜·금액·서류는 문서와 아래 "확인된 사실"에 있는 것만 쓰세요. (3) 모르는 것은 "문서에 없어요"라고 쓰세요. (4) 짧고 쉬운 존댓말로 쓰세요. (5) 이모지와 과한 감탄은 쓰지 마세요.',
      },
      {
        role: 'user',
        content: `아래 안내문을 3~4개의 짧은 문장으로 아주 쉽게 설명해 주세요. 그다음 꼭 해야 할 일을 2~3개, 각각 "- "로 시작하는 한 줄로 정리해 주세요. 마지막에는 "확인할 점: "으로 시작하는 한 줄을 덧붙여 주세요.\n\n[안내문]\n${req.source.slice(0, 3000)}\n\n[확인된 사실]\n${req.facts.join('\n')}`,
      },
    ]
  }
  return [
    {
      role: 'system',
      content:
        'You explain official notices (bills, appointments, fines, applications) in very plain English for people who are new to reading bureaucracy or new to the country. Strict rules: (1) Never invent facts that are not in the notice or the confirmed facts below. (2) Use only the dates, amounts and documents that appear in the notice. (3) If something is unknown, say "Not stated in the notice." (4) Use short, simple sentences. (5) No emojis and no hype.',
    },
    {
      role: 'user',
      content: `Explain this notice in 3–4 very short, plain sentences. Then list 2–3 things the reader must do, each as a bullet starting with "- ". Finish with one line starting with "Check: " about something the notice does not answer.\n\n[NOTICE]\n${req.source.slice(0, 3000)}\n\n[CONFIRMED FACTS]\n${req.facts.join('\n')}`,
    },
  ]
}

export interface ExplainResult {
  text: string
  device: AiDevice
}

export async function explainNotice(req: ExplainRequest, cb: ExplainCallbacks = {}): Promise<ExplainResult> {
  cb.onStatus?.('loading')
  const model = await loadModel(cb.onProgress)
  cb.onStatus?.('ready')
  cb.onStatus?.('generating')
  const tf = await import('@huggingface/transformers')
  let full = ''
  const streamer = new tf.TextStreamer(model.tokenizer, {
    skip_prompt: true,
    skip_special_tokens: true,
    callback_function: (piece: string) => {
      full += piece
      cb.onToken?.(full)
    },
  })
  const messages = buildMessages(req)
  const out = await model.generator(messages, {
    max_new_tokens: 300,
    do_sample: false,
    repetition_penalty: 1.08,
    streamer,
  })
  if (!full.trim() && Array.isArray(out) && out[0]) {
    const gt = out[0].generated_text
    if (Array.isArray(gt)) {
      const last = gt[gt.length - 1]
      full = typeof last === 'string' ? last : (last?.content ?? '')
    } else if (typeof gt === 'string') {
      full = gt
    }
  }
  cb.onStatus?.('done')
  return { text: full.trim(), device: model.device }
}
