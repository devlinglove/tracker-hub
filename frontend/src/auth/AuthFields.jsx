import { useState } from 'react';
import { Box, IconButton, InputAdornment, MenuItem, TextField, Typography } from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { getAuthType, getPath } from './authTypes';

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

/** Renders the fields for the selected auth type, grouped by `field.group`. */
export default function AuthFields({ auth, errors, onFieldChange }) {
  const def = getAuthType(auth?.type);
  if (!def || def.fields.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        Nothing to configure. Requests go to the vendor without credentials.
      </Typography>
    );
  }

  const visible = def.fields.filter((f) => !f.showIf || f.showIf(auth));
  const groups = visible.reduce((acc, f) => {
    (acc[f.group] ||= []).push(f);
    return acc;
  }, {});

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {Object.entries(groups).map(([group, fields]) => (
        <Box key={group} component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
          <Typography component="legend" variant="caption" color="text.secondary" sx={{ mb: 1, fontWeight: 600 }}>
            {group}
          </Typography>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)' } }}>
            {fields.map((f) => {
              const common = {
                id: `auth-${f.path}`,
                label: f.label,
                required: f.required,
                value: getPath(auth, f.path) ?? '',
                onChange: (e) => onFieldChange(f.path, e.target.value),
                error: Boolean(errors[f.path]),
                helperText: errors[f.path] || f.helper,
              };
              if (f.kind === 'password') return <SecretField key={f.path} {...common} />;
              if (f.kind === 'select')
                return (
                  <TextField key={f.path} {...common} select>
                    {f.options.map((o) => (
                      <MenuItem key={o.value} value={o.value}>
                        {o.label}
                      </MenuItem>
                    ))}
                  </TextField>
                );
              return <TextField key={f.path} {...common} type={f.kind === 'number' ? 'number' : 'text'} />;
            })}
          </Box>
        </Box>
      ))}
    </Box>
  );
}
