import { MenuItem, TextField } from '@mui/material';
import { useGetIntegrationsQuery } from '../store/api';

/** Dropdown of integrations; '' means all. */
export default function IntegrationFilter({ value, onChange, sx }) {
  const { data: integrations = [] } = useGetIntegrationsQuery();

  return (
    <TextField
      select
      label="Integration"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      sx={{ minWidth: 200, maxWidth: 260, ...sx }}
      fullWidth={false}
    >
      <MenuItem value="">All integrations</MenuItem>
      {integrations.map((i) => (
        <MenuItem key={i._id} value={i._id}>
          {i.name}
        </MenuItem>
      ))}
    </TextField>
  );
}
