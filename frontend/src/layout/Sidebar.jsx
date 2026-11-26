import { Box, List, ListItemButton, ListItemIcon, ListItemText } from '@mui/material';
import { NavLink, useLocation } from 'react-router-dom';
import Logo from './Logo';
import { NAV_ITEMS } from './navItems';

export default function Sidebar({ onNavigate }) {
  const { pathname } = useLocation();

  return (
    <Box component="nav" aria-label="Main" sx={{ px: 1.25, py: 2 }}>
      <Box sx={{ px: 1, mb: 3 }}>
        <Logo />
      </Box>
      <List disablePadding sx={{ display: 'grid', gap: 0.5 }}>
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <ListItemButton
            key={to}
            component={NavLink}
            to={to}
            onClick={onNavigate}
            selected={pathname.startsWith(to)}
            sx={{ py: 0.75, px: 1.25 }}
          >
            <ListItemIcon sx={{ minWidth: 32, color: 'text.primary' }}>
              <Icon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary={label} primaryTypographyProps={{ fontSize: '0.875rem', noWrap: true }} />
          </ListItemButton>
        ))}
      </List>
    </Box>
  );
}
