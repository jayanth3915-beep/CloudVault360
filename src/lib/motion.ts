import type { Transition, Variants } from 'framer-motion'

// Natural easing curves aligned with "Motion should communicate, not decorate"
export const EASE_CALM = [0.22, 1, 0.36, 1] as const

export const TRANSITION_PAGE: Transition = {
  duration: 0.3,
  ease: EASE_CALM,
}

export const TRANSITION_MODAL: Transition = {
  duration: 0.24,
  ease: EASE_CALM,
}

export const TRANSITION_SPRING_SOFT: Transition = {
  type: 'spring',
  stiffness: 340,
  damping: 32,
  mass: 0.85,
}

export const fadeUpVariant: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.36, ease: EASE_CALM },
  },
}

export const fadeInVariant: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.28, ease: EASE_CALM },
  },
}

export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.055,
      delayChildren: 0.04,
    },
  },
}

export const viewportOnce = {
  once: true,
  margin: '-60px',
} as const
