import { describe, expect, it, vi } from 'vitest'
import { createEventBus, type DomainEventMap } from '@/core/events/eventBus'

describe('eventBus (typed domain event bus)', () => {
  it('subscribes and emits payload to listeners', () => {
    const bus = createEventBus<DomainEventMap>()
    const handler = vi.fn()

    bus.on('auth:signed-in', handler)
    bus.emit('auth:signed-in', { uid: 'user-123' })

    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler).toHaveBeenCalledWith({ uid: 'user-123' })
  })

  it('supports void events such as auth:signed-out', () => {
    const bus = createEventBus<DomainEventMap>()
    const handler = vi.fn()

    bus.on('auth:signed-out', handler)
    bus.emit('auth:signed-out')

    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('unsubscribes using returned cleanup function', () => {
    const bus = createEventBus<DomainEventMap>()
    const handler = vi.fn()

    const unsubscribe = bus.on('auth:signed-out', handler)
    unsubscribe()
    bus.emit('auth:signed-out')

    expect(handler).not.toHaveBeenCalled()
  })

  it('unsubscribes using off() and clears all listeners using clear()', () => {
    const bus = createEventBus<DomainEventMap>()
    const handlerA = vi.fn()
    const handlerB = vi.fn()

    bus.on('auth:signed-out', handlerA)
    bus.on('auth:signed-in', handlerB)

    bus.off('auth:signed-out', handlerA)
    bus.emit('auth:signed-out')
    expect(handlerA).not.toHaveBeenCalled()

    bus.clear()
    bus.emit('auth:signed-in', { uid: 'u1' })
    expect(handlerB).not.toHaveBeenCalled()
  })

  it('does not throw when emitting an event with no listeners or removing unknown handler', () => {
    const bus = createEventBus<DomainEventMap>()
    const handler = vi.fn()

    expect(() => bus.emit('auth:signed-out')).not.toThrow()
    expect(() => bus.off('auth:signed-out', handler)).not.toThrow()
  })
})
