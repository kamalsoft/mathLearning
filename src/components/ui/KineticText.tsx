import { Fragment, type CSSProperties } from "react";

// Words rise from a masked line, one after another. Screen readers get the sentence once; the split words are hidden from them.
export default function KineticText({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, i) => (
          <Fragment key={i}>
            {i > 0 && " "}
            <span className="kinetic-mask">
              <span className="kinetic-word" style={{ "--i": i } as CSSProperties}>{word}</span>
            </span>
          </Fragment>
        ))}
      </span>
    </>
  );
}
