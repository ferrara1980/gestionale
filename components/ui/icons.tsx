import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function base(props: IconProps) {
  return {
    viewBox: "0 0 20 20",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    ...props,
  };
}

export function IconPlus(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M10 4.5v11M4.5 10h11" />
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="9" cy="9" r="4.5" />
      <path d="m12.5 12.5 3 3" />
    </svg>
  );
}

export function IconBox(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.5 7.2 10 4.2l6.5 3v6.2L10 16.4 3.5 13.4V7.2Z" />
      <path d="M3.6 7.3 10 10.2l6.4-2.9M10 10.2v6.1" />
    </svg>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M16 10H4.5M8.5 6.5 5 10l3.5 3.5" />
    </svg>
  );
}

export function IconTrash(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4.5 6.5h11M8 6.4V4.8h4v1.6M7.2 6.5l.5 9h4.6l.5-9" />
    </svg>
  );
}

export function IconEye(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.2 10S5.2 5.2 10 5.2 17.8 10 17.8 10 14.8 14.8 10 14.8 2.2 10 2.2 10Z" />
      <circle cx="10" cy="10" r="2.1" />
    </svg>
  );
}

export function IconDownload(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M10 4v8M7 9.2 10 12.2 13 9.2M5 15.5h10" />
    </svg>
  );
}

export function IconUpload(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M10 12.2V4M7 6.8 10 3.8 13 6.8M5 15.5h10" />
    </svg>
  );
}

export function IconPrint(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M6 7V3.8h8V7" />
      <path d="M6 13.2H4.8A1.8 1.8 0 0 1 3 11.4V8.2A1.8 1.8 0 0 1 4.8 6.4h10.4A1.8 1.8 0 0 1 17 8.2v3.2a1.8 1.8 0 0 1-1.8 1.8H14" />
      <path d="M6 11.2h8V16.2H6V11.2Z" />
    </svg>
  );
}

export function IconSun(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="10" cy="10" r="3.2" />
      <path d="M10 2.8v1.8M10 15.4v1.8M2.8 10h1.8M15.4 10h1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M15.3 4.7 14 6M6 14l-1.3 1.3" />
    </svg>
  );
}

export function IconMoon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M14.2 12.6A5.4 5.4 0 0 1 8.2 4.2 5.6 5.6 0 1 0 14.2 12.6Z" />
    </svg>
  );
}

export function IconTruck(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 13.5V6.8h8.2V13.5M11.2 9.2h3.1L16.8 11.6V13.5H11.2" />
      <circle cx="6.2" cy="14.6" r="1.3" />
      <circle cx="14.2" cy="14.6" r="1.3" />
    </svg>
  );
}
