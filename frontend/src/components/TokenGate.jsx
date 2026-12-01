import { useState } from 'react';

export default function TokenGate({ onSubmit, error }) {
  const [value, setValue] = useState('');
  return (
    <div className="gate">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onSubmit(value.trim());
        }}
      >
        <h1>SpaceCA</h1>
        <p>
          Paste your API token. Create one with <code>python main.py --token</code> in <code>src/</code>.
        </p>
        <input
          type="password"
          autoFocus
          autoComplete="off"
          placeholder="API token"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {error && <p className="warn">{error}</p>}
        <button className="primary">Connect</button>
      </form>
    </div>
  );
}
