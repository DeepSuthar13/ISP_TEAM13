import { useEffect, useRef, useState } from 'react'
import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from 'framer-motion'
import { pushTap, store } from './store.js'

const isCoarse = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

/* Feeds the 3D scene: pointer position, drag, taps, scroll. */
export function usePointerInput() {
  useEffect(() => {
    const isUi = (t) => t?.closest?.('a,button,input,textarea,select,[data-ui]')
    const drag = { on: false, x: 0, y: 0, moved: 0 }
    const setNdc = (e) => {
      store.ndc.x = (e.clientX / innerWidth) * 2 - 1
      store.ndc.y = -((e.clientY / innerHeight) * 2 - 1)
    }
    const onMove = (e) => {
      setNdc(e)
      if (e.pointerType === 'mouse' || drag.on) store.active = true
      if (drag.on) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y
        store.dragDX += dx; store.dragDY += dy
        drag.moved += Math.abs(dx) + Math.abs(dy)
        drag.x = e.clientX; drag.y = e.clientY
      }
    }
    const onDown = (e) => {
      if (isUi(e.target) || scrollY > innerHeight * 0.8) return
      setNdc(e)
      drag.on = true; drag.x = e.clientX; drag.y = e.clientY; drag.moved = 0
      store.down = true; store.active = true
    }
    const onUp = (e) => {
      if (drag.on && drag.moved < 8) pushTap(store.ndc.x, store.ndc.y)
      drag.on = false; store.down = false
      if (e.pointerType !== 'mouse') store.active = false
    }
    const onLeave = () => { store.active = false }
    const onScroll = () => { store.scroll = scrollY / innerHeight }
    const onResize = () => { store.aspect = innerWidth / innerHeight }
    onResize(); onScroll()
    addEventListener('pointermove', onMove, { passive: true })
    addEventListener('pointerdown', onDown, { passive: true })
    addEventListener('pointerup', onUp)
    addEventListener('pointercancel', onUp)
    addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', onResize)
    document.documentElement.addEventListener('mouseleave', onLeave)
    return () => {
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerdown', onDown)
      removeEventListener('pointerup', onUp)
      removeEventListener('pointercancel', onUp)
      removeEventListener('scroll', onScroll)
      removeEventListener('resize', onResize)
      document.documentElement.removeEventListener('mouseleave', onLeave)
    }
  }, [])
}

/* A copper light that follows the cursor, with a lagging ring that grows over links. */
export function Cursor() {
  const [coarse, setCoarse] = useState(true)
  const [hover, setHover] = useState(false)
  const [down, setDown] = useState(false)
  const x = useMotionValue(-200), y = useMotionValue(-200)
  const dotX = useSpring(x, { stiffness: 900, damping: 45, mass: 0.2 })
  const dotY = useSpring(y, { stiffness: 900, damping: 45, mass: 0.2 })
  const ringX = useSpring(x, { stiffness: 220, damping: 22, mass: 0.5 })
  const ringY = useSpring(y, { stiffness: 220, damping: 22, mass: 0.5 })
  const orbX = useSpring(x, { stiffness: 60, damping: 18 })
  const orbY = useSpring(y, { stiffness: 60, damping: 18 })

  useEffect(() => {
    setCoarse(isCoarse())
    const move = (e) => {
      x.set(e.clientX); y.set(e.clientY)
      setHover(!!e.target?.closest?.('a,button,[data-ui],.tilt'))
    }
    const d = () => setDown(true), u = () => setDown(false)
    addEventListener('pointermove', move, { passive: true })
    addEventListener('pointerdown', d)
    addEventListener('pointerup', u)
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerdown', d); removeEventListener('pointerup', u) }
  }, [x, y])

  if (coarse) return null
  return (
    <div className="cursor" aria-hidden="true">
      <motion.div className="cursor__orb" style={{ x: orbX, y: orbY }} />
      <motion.div className="cursor__ring" style={{ x: ringX, y: ringY }} animate={{ scale: down ? 0.75 : hover ? 1.9 : 1, opacity: hover ? 0.9 : 0.55 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} />
      <motion.div className="cursor__dot" style={{ x: dotX, y: dotY }} animate={{ scale: hover ? 0.4 : 1 }} />
    </div>
  )
}

/* Button that leans toward the pointer. */
export function Magnetic({ strength = 0.32, as = 'a', children, ...props }) {
  const Tag = motion[as]
  const ref = useRef(null)
  const x = useSpring(0, { stiffness: 220, damping: 15, mass: 0.4 })
  const y = useSpring(0, { stiffness: 220, damping: 15, mass: 0.4 })
  const move = (e) => {
    const r = ref.current.getBoundingClientRect()
    x.set((e.clientX - (r.left + r.width / 2)) * strength)
    y.set((e.clientY - (r.top + r.height / 2)) * strength)
  }
  const leave = () => { x.set(0); y.set(0) }
  return (
    <Tag ref={ref} data-ui style={{ x, y }} onPointerMove={move} onPointerLeave={leave}
      whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} {...props}>
      {children}
    </Tag>
  )
}

/* Card that tilts in 3D toward the pointer, with a moving glare. */
export function Tilt({ children, className = '', max = 9, ...rest }) {
  const ref = useRef(null)
  const mx = useMotionValue(0.5), my = useMotionValue(0.5)
  const rx = useSpring(useTransform(my, [0, 1], [max, -max]), { stiffness: 200, damping: 18 })
  const ry = useSpring(useTransform(mx, [0, 1], [-max, max]), { stiffness: 200, damping: 18 })
  const gx = useTransform(mx, (v) => v * 100 + '%')
  const gy = useTransform(my, (v) => v * 100 + '%')
  const glare = useMotionTemplate`radial-gradient(260px circle at ${gx} ${gy}, rgba(255,190,90,0.2), transparent 60%)`
  const move = (e) => {
    const r = ref.current.getBoundingClientRect()
    mx.set((e.clientX - r.left) / r.width)
    my.set((e.clientY - r.top) / r.height)
  }
  const leave = () => { mx.set(0.5); my.set(0.5) }
  return (
    <motion.div ref={ref} className={'tilt ' + className} onPointerMove={move} onPointerLeave={leave}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900, transformStyle: 'preserve-3d' }}
      whileHover={{ scale: 1.025 }} {...rest}>
      <motion.div className="tilt__glare" style={{ background: glare }} />
      <div className="tilt__inner">{children}</div>
    </motion.div>
  )
}

/* Letters lift and glow as the cursor passes over them. */
export function useLetterField(ref) {
  useEffect(() => {
    const root = ref.current
    if (!root || isCoarse()) return
    let raf = 0, px = -999, py = -999, pending = false
    const run = () => {
      pending = false
      const chars = root.querySelectorAll('.ch')
      const f = []
      for (const el of chars) {
        const b = el.getBoundingClientRect()
        const d = Math.hypot(px - (b.left + b.width / 2), py - (b.top + b.height / 2))
        f.push(Math.max(0, 1 - d / 150) ** 2)
      }
      chars.forEach((el, i) => el.style.setProperty('--f', f[i].toFixed(3)))
    }
    const move = (e) => { px = e.clientX; py = e.clientY; if (!pending) { pending = true; raf = requestAnimationFrame(run) } }
    const leave = () => { px = py = -999; if (!pending) { pending = true; raf = requestAnimationFrame(run) } }
    addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('mouseleave', leave)
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', move); document.documentElement.removeEventListener('mouseleave', leave) }
  }, [ref])
}
