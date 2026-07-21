import { ReactNode } from "react";

type Tone = "pos" | "neu" | "neg" | "info" | "gray";

const tones: Record<Tone, string> = {
  pos: "bg-posbg text-posfg",
  neu: "bg-neubg text-neufg",
  neg: "bg-negbg text-negfg",
  info: "bg-datablue text-headerblue",
  gray: "bg-slate-100 text-slate-600",
};

export function Badge({
  children,
  tone = "gray",
  title,
}: {
  children: ReactNode;
  tone?: Tone;
  title?: string;
}) {
  return (
    <span className={`pill ${tones[tone]}`} title={title}>
      {children}
    </span>
  );
}
