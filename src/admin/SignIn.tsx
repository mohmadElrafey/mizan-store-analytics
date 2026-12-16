import { useEffect, useRef, useState } from 'react';
import { type Failure, signIn } from './api';
import { useCopy } from './copy';
import styles from './Form.module.css';

/** The password form: the whole page at first, a small window when a session ends in the middle of work. */
export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const copy = useCopy();
  const input = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [working, setWorking] = useState(false);
  const [mistake, setMistake] = useState<Failure | 'empty' | null>(null);

  useEffect(() => {
    if (!input.current) return;
    input.current.focus();
    // A dialog opens after its content is ready and looks for this attribute, which React does not write.
    input.current.autofocus = true;
  }, []);

  const submit = async (): Promise<void> => {
    if (working) return;
    if (password === '') {
      setMistake('empty');
      input.current?.focus();
      return;
    }
    setWorking(true);
    const answer = await signIn(password);
    setWorking(false);
    if (answer.ok) return onSignedIn();
    setMistake(answer.error);
    input.current?.select();
  };

  return (
    <form
      className={styles.signIn}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className={styles.field}>
        <label htmlFor="password">{copy.signIn.password}</label>
        <input
          ref={input}
          id="password"
          className="field"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          value={password}
          aria-invalid={mistake !== null}
          aria-describedby={mistake ? 'password-mistake' : undefined}
          onChange={(event) => setPassword(event.target.value)}
        />
        {mistake && (
          <p id="password-mistake" className={styles.mistake} role="alert">
            {mistake === 'empty' ? copy.signIn.emptyPassword : copy.errors[mistake]}
          </p>
        )}
      </div>
      <button type="submit" className="button primary" aria-disabled={working}>
        {copy.signIn.submit}
      </button>
    </form>
  );
}
