import { useEffect, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
type Props = {
  current?: string;
  choice: File | null;
  change: (value: File | null) => void;
  remove?: () => void;
  busy: boolean;
};

export function ProfilePhoto({ current, choice, change, remove, busy }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const [preview, render] = useState<string>(),
    [error, fail] = useState("");
  useEffect(() => {
    if (!choice) {
      render(undefined);
      return;
    }
    const url = URL.createObjectURL(choice);
    render(url);
    return () => URL.revokeObjectURL(url);
  }, [choice]);
  const image = preview || current;
  return (
    <section className="profileEdit">
      <span className="portrait">
        {image ? (
          <img
            src={image}
            alt="Profile preview"
            onError={() => {
              if (choice) {
                fail("Could not open that photo. Choose another one.");
                change(null);
              }
            }}
          />
        ) : (
          <Camera />
        )}
      </span>
      <div>
        <input
          hidden
          type="file"
          ref={picker}
          aria-label="Choose profile image"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const selected = e.target.files?.[0];
            e.target.value = "";
            if (!selected) return;
            fail("");
            if (
              !["image/jpeg", "image/png", "image/webp"].includes(
                selected.type,
              ) ||
              selected.size > 5242880 ||
              !selected.size
            ) {
              fail("Choose a JPG, PNG or WebP up to 5 MB.");
              return;
            }
            change(selected);
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          <Camera />
          {image ? "Change photo" : "Add profile photo"}
        </button>
        {choice ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              change(null);
              fail("");
            }}
          >
            Cancel selection
          </button>
        ) : current && remove ? (
          <button type="button" disabled={busy} onClick={remove}>
            <Trash2 />
            Remove photo
          </button>
        ) : null}
        <small>JPG, PNG or WebP · up to 5 MB</small>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
