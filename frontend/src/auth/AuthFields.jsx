import { useState } from 'react';
import { Box, IconButton, InputAdornment, TextField, Typography } from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { getAuthType } from './authTypes';

function SecretField(props) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      {...props}
      type={shown ? 'text' : 'password'}
      autoComplete="new-password"
      slotProps={{
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                size="small"
                aria-label={shown ? `Hide ${props.label}` : `Show ${props.label}`}
                onClick={() => setShown((s) => !s)}
                edge="end"
              >
                {shown ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

/** Credential inputs for the provider's auth type. */
export default function AuthFields({ type, credentials, errors, onFieldChange }) {
  const def = getAuthType(type);
  if (!def || def.fields.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        Nothing to enter. Requests go to the vendor without credentials.
      </Typography>
    );
  }

  return (
    <Box component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
      <Typography component="legend" variant="caption" color="text.secondary" sx={{ mb: 1, fontWeight: 600 }}>
        Credentials
      </Typography>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)' } }}>
        {def.fields.map((f) => {
          const common = {
            id: `cred-${f.key}`,
            label: f.label,
            required: true,
            value: credentials?.[f.key] ?? '',
            onChange: (e) => onFieldChange(f.key, e.target.value),
            error: Boolean(errors[f.key]),
            helperText: errors[f.key],
          };
          return f.kind === 'password' ? (
            <SecretField key={f.key} {...common} />
          ) : (
            <TextField key={f.key} {...common} autoComplete="off" />
          );
        })}
      </Box>
    </Box>
  );
}
