import DashboardOutlined from '@mui/icons-material/GridViewOutlined';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import MemoryOutlined from '@mui/icons-material/MemoryOutlined';
import PowerOutlined from '@mui/icons-material/PowerOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import SyncOutlined from '@mui/icons-material/SyncOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';

export const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: DashboardOutlined },
  { to: '/live-map', label: 'Live Map', icon: PlaceOutlined },
  { to: '/devices', label: 'Devices', icon: MemoryOutlined },
  { to: '/api-vendors', label: 'API Vendor Registration', icon: PowerOutlined },
  { to: '/sync-logs', label: 'Sync Logs', icon: SyncOutlined },
  { to: '/reports', label: 'Reports', icon: DescriptionOutlined },
  { to: '/settings', label: 'Settings', icon: SettingsOutlined },
];
