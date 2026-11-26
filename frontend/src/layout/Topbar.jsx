import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Box, Button, IconButton, InputAdornment, Menu, MenuItem, TextField, Tooltip } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import NotificationsNoneOutlined from '@mui/icons-material/NotificationsNoneOutlined';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import MenuIcon from '@mui/icons-material/Menu';
import { toggleThemeMode } from '../store/uiSlice';

export default function Topbar({ onOpenNav }) {
  const dispatch = useDispatch();
  const mode = useSelector((s) => s.ui.themeMode);
  const [anchor, setAnchor] = useState(null);

  return (
    <Box
      component="header"
      sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1.5, px: { xs: 1.5, md: 3 }, justifyContent: 'flex-end' }}
    >
      <IconButton onClick={onOpenNav} aria-label="Open menu" sx={{ display: { md: 'none' }, mr: 'auto' }}>
        <MenuIcon />
      </IconButton>
      <TextField
        placeholder="Vehicle / Device No Search"
        aria-label="Search vehicles or devices"
        sx={{ width: { xs: 180, sm: 235 } }}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
            sx: { fontSize: '0.8125rem' },
          },
        }}
      />
      <Tooltip title={mode === 'dark' ? 'Light theme' : 'Dark theme'}>
        <IconButton aria-label="Toggle theme" onClick={() => dispatch(toggleThemeMode())}>
          {mode === 'dark' ? <DarkModeOutlined fontSize="small" /> : <LightModeOutlined fontSize="small" />}
        </IconButton>
      </Tooltip>
      <IconButton aria-label="Notifications">
        <NotificationsNoneOutlined fontSize="small" />
      </IconButton>
      <Button
        color="inherit"
        endIcon={<KeyboardArrowDown />}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={{ bgcolor: 'action.hover', fontWeight: 700, fontSize: '0.75rem' }}
      >
        Admin
      </Button>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        <MenuItem onClick={() => setAnchor(null)}>Profile</MenuItem>
        <MenuItem onClick={() => setAnchor(null)}>Sign out</MenuItem>
      </Menu>
    </Box>
  );
}
