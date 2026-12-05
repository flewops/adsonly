import { useEffect, useRef, useState } from 'react';
import { useActions } from '../../api/actions';
import { CAMPAIGN_NAME_MAX } from '../../domain/engine';

/** A campaign's name, with a Rename button that turns it into a field in place. Enter saves, Escape puts it back. */
export function CampaignName({ id, name, as: Tag = 'p' }: { id: string; name: string; as?: 'p' | 'h2' | 'h3' }) {
  const actions = useActions();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string>();
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) field.current?.select();
  }, [editing]);

  const open = () => {
    setValue(name);
    setError(undefined);
    setEditing(true);
  };
  const save = async () => {
    const r = await actions.rename(id, value);
    if (r.ok) setEditing(false);
    else setError(r.error);
  };

  if (!editing)
    return (
      <div className="cn">
        <Tag className="cn-name">{name}</Tag>
        <button type="button" className="btn-ghost btn-sm" onClick={open} aria-label={`Rename ${name}`}>
          Rename
        </button>
      </div>
    );
  return (
    <form
      className="cn is-editing"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className="pl-field">
        <span className="sr-only">Campaign name</span>
        <input
          ref={field}
          autoFocus
          type="text"
          name="campaign-name"
          autoComplete="off"
          maxLength={CAMPAIGN_NAME_MAX}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(undefined);
          }}
          onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
          aria-invalid={!!error}
        />
      </label>
      <button type="submit" className="btn-primary btn-sm">
        Save
      </button>
      <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(false)}>
        Cancel
      </button>
      {error && (
        <p className="cn-err" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
