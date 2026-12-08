export interface DomainEventMap {
  'auth:signed-in': { uid: string }
  'auth:signed-out': void
}

type EventHandler<T> = (payload: T) => void

export interface IEventBus<TEvents extends Record<string, unknown>> {
  on<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): () => void
  off<K extends keyof TEvents>(event: K, handler: EventHandler<TEvents[K]>): void
  emit<K extends keyof TEvents>(
    event: K,
    ...args: TEvents[K] extends void ? [] : [payload: TEvents[K]]
  ): void
  clear(): void
}

export function createEventBus<
  TEvents extends Record<string, unknown>,
>(): IEventBus<TEvents> {
  const listeners = new Map<keyof TEvents, Set<EventHandler<unknown>>>()

  function on<K extends keyof TEvents>(
    event: K,
    handler: EventHandler<TEvents[K]>,
  ): () => void {
    let eventListeners = listeners.get(event)
    if (!eventListeners) {
      eventListeners = new Set()
      listeners.set(event, eventListeners)
    }
    eventListeners.add(handler as EventHandler<unknown>)

    return () => {
      off(event, handler)
    }
  }

  function off<K extends keyof TEvents>(
    event: K,
    handler: EventHandler<TEvents[K]>,
  ): void {
    const eventListeners = listeners.get(event)
    if (!eventListeners) return
    eventListeners.delete(handler as EventHandler<unknown>)
    if (eventListeners.size === 0) {
      listeners.delete(event)
    }
  }

  function emit<K extends keyof TEvents>(
    event: K,
    ...args: TEvents[K] extends void ? [] : [payload: TEvents[K]]
  ): void {
    const eventListeners = listeners.get(event)
    if (!eventListeners) return
    const payload = args[0] as TEvents[K]
    for (const handler of Array.from(eventListeners)) {
      handler(payload)
    }
  }

  function clear(): void {
    listeners.clear()
  }

  return { on, off, emit, clear }
}

export const eventBus = createEventBus<DomainEventMap>()
