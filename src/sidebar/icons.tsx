import type { JSX } from "solid-js"

type IconProps = { class?: string }

function svg(props: IconProps, children: JSX.Element, extra?: { fill?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill={extra?.fill ?? "none"}
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={props.class}
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export function IconEdit(props: IconProps) {
  return svg(
    props,
    <>
      <path d="M8.5 2.5H4a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 4 13.5h8a1.5 1.5 0 0 0 1.5-1.5V7.5" />
      <path d="M11.6 2.3a1.2 1.2 0 0 1 1.7 1.7l-5.2 5.2-2.2.5.5-2.2 5.2-5.2Z" />
    </>,
  )
}

export function IconSearch(props: IconProps) {
  return svg(
    props,
    <>
      <circle cx="7" cy="7" r="4.2" />
      <path d="m10.2 10.2 3 3" />
    </>,
  )
}

export function IconClose(props: IconProps) {
  return svg(props, <path d="m4 4 8 8M12 4l-8 8" />)
}

export function IconChevronDown(props: IconProps) {
  return svg(props, <path d="m4 6 4 4 4-4" />)
}

export function IconFolder(props: IconProps) {
  return svg(
    props,
    <path d="M1.8 4.2A1.2 1.2 0 0 1 3 3h3l1.3 1.5H13a1.2 1.2 0 0 1 1.2 1.2v6.1A1.2 1.2 0 0 1 13 13H3a1.2 1.2 0 0 1-1.2-1.2V4.2Z" />,
  )
}

export function IconPlus(props: IconProps) {
  return svg(props, <path d="M8 3.2v9.6M3.2 8h9.6" />)
}

export function IconDots(props: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class={props.class} aria-hidden="true">
      <circle cx="3.5" cy="8" r="1.15" />
      <circle cx="8" cy="8" r="1.15" />
      <circle cx="12.5" cy="8" r="1.15" />
    </svg>
  )
}

export function IconAutomations(props: IconProps) {
  return svg(
    props,
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 4.8V8l2.2 1.4" />
    </>,
  )
}

export function IconSettings(props: IconProps) {
  return svg(
    props,
    <>
      <circle cx="8" cy="8" r="2" />
      <path d="M8 1.9v1.5M8 12.6v1.5M1.9 8h1.5M12.6 8h1.5M3.7 3.7l1.05 1.05M11.25 11.25l1.05 1.05M12.3 3.7l-1.05 1.05M4.75 11.25 3.7 12.3" />
    </>,
  )
}
