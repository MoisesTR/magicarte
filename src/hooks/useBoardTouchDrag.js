import { useEffect, useRef, useState } from 'react'
import { autoScrollDelta, createTouchDragController, dropStatusFromElement } from '../utils/boardTouchDrag'

const pointOf = (event) => {
  const touch = event.changedTouches?.[0] || event.touches?.[0]
  return touch ? { x: touch.clientX, y: touch.clientY } : null
}

const statusAt = ({ x, y }) => dropStatusFromElement(document.elementFromPoint(x, y))

const hasCoarsePointer = () => {
  try {
    return window.matchMedia('(pointer: coarse)').matches
  } catch {
    return false
  }
}

/**
 * Long-press touch dragging for board cards. Mouse dragging keeps using native
 * HTML5 drag and drop; on touch screens that native path is turned off so the
 * browser does not fight this gesture.
 */
export default function useBoardTouchDrag(onDrop) {
  const [drag, setDrag] = useState(null)
  const onDropRef = useRef(onDrop)
  const suppressClickRef = useRef(false)
  const controllerRef = useRef(null)
  const [nativeDrag] = useState(() => !hasCoarsePointer())

  useEffect(() => { onDropRef.current = onDrop }, [onDrop])

  useEffect(() => {
    let frame = null
    let lastPoint = null

    const scrollLoop = () => {
      if (lastPoint) {
        const delta = autoScrollDelta(lastPoint.y, window.innerHeight)
        if (delta) {
          window.scrollBy(0, delta)
          const status = statusAt(lastPoint)
          setDrag((current) => (current && current.status !== status ? { ...current, status } : current))
        }
      }
      frame = requestAnimationFrame(scrollLoop)
    }

    const handleMove = (event) => {
      const point = pointOf(event)
      if (point && controllerRef.current.move(point)) event.preventDefault()
    }
    const handleEnd = (event) => {
      const point = pointOf(event) || lastPoint
      if (point && controllerRef.current.end(point)) {
        suppressClickRef.current = true
        setTimeout(() => { suppressClickRef.current = false }, 400)
      }
      detach()
    }
    const handleCancel = () => {
      controllerRef.current.cancel()
      detach()
    }
    const detach = () => {
      document.removeEventListener('touchmove', handleMove)
      document.removeEventListener('touchend', handleEnd)
      document.removeEventListener('touchcancel', handleCancel)
    }

    controllerRef.current = {
      ...createTouchDragController({
        statusAt,
        onStart: (id, point) => {
          lastPoint = point
          setDrag({ id, x: point.x, y: point.y, status: statusAt(point) })
          navigator.vibrate?.(15)
          frame = requestAnimationFrame(scrollLoop)
        },
        onMove: (point, status) => {
          lastPoint = point
          setDrag((current) => (current ? { ...current, x: point.x, y: point.y, status } : current))
        },
        onDrop: (id, status) => onDropRef.current(id, status),
        onEnd: () => {
          lastPoint = null
          if (frame) cancelAnimationFrame(frame)
          frame = null
          setDrag(null)
        },
      }),
      attach() {
        document.addEventListener('touchmove', handleMove, { passive: false })
        document.addEventListener('touchend', handleEnd)
        document.addEventListener('touchcancel', handleCancel)
      },
      detach,
    }

    return () => {
      controllerRef.current.cancel()
      detach()
    }
  }, [])

  return {
    nativeDrag,
    draggingId: drag?.id ?? null,
    hoverStatus: drag?.status ?? null,
    ghost: drag ? { x: drag.x, y: drag.y } : null,
    cardTouchProps: (id) => ({
      onTouchStart: (event) => {
        if (event.touches.length !== 1) return
        const point = pointOf(event)
        if (!point) return
        controllerRef.current.detach()
        controllerRef.current.start(id, point)
        controllerRef.current.attach()
      },
      onContextMenu: (event) => event.preventDefault(),
      style: { WebkitTouchCallout: 'none' },
    }),
    /** True once for the synthetic click that follows a touch drop. */
    consumeClick() {
      if (!suppressClickRef.current) return false
      suppressClickRef.current = false
      return true
    },
  }
}
