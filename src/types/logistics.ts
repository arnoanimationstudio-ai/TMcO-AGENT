export type Language = 'fa' | 'en';
export type ThemeMode = 'dark' | 'light';

export type WindowId =
  | 'ai-assistant'
  | 'telemetry'
  | 'weather-poi'
  | 'smart-dispatch'
  | 'maintenance-waybill'
  | 'support-desk'
  | 'profile-rbac';

export interface BilingualText {
  fa: string;
  en: string;
}

export type VehicleType = 'curtainside' | 'double_axle' | 'box_light' | 'reefer';
export type VehicleStatus = 'ready' | 'reserved' | 'in_transit' | 'maintenance';

export interface Vehicle {
  id: string;
  code: string;
  type: VehicleType;
  plateFa: string;
  plateEn: string;
  status: VehicleStatus;
  hubId: string;
  corridorId?: string;
  capacityTons: number;
  odometerKm: number;
  nextServiceKm: number;
  tireHealthPct: number;
  brakeHealthPct: number;
  fuelConsumptionL100: number;
  baselineFuelL100: number;
  driverId?: string;
  progressPct?: number;
}

export type DriverStatus = 'on_route' | 'mandatory_rest' | 'standby';

export interface Driver {
  id: string;
  name: BilingualText;
  code: string;
  phone: string;
  status: DriverStatus;
  hubId: string;
  remainingDriveHours: number;
  licenseGrade: string;
  assignedVehicleId?: string;
  rating: number;
}

export type DockStatus = 'occupied' | 'empty';

export interface LoadingDock {
  id: string;
  code: string;
  status: DockStatus;
  vehicleCode?: string;
  cargoSummary?: BilingualText;
  etaMinutes?: number;
}

export type HubLoadLevel = 'empty' | 'optimal' | 'near_full' | 'full';

export interface LogisticsHub {
  id: string;
  name: BilingualText;
  city: BilingualText;
  code: string;
  totalPallets: number;
  usedPallets: number;
  totalTonnage: number;
  usedTonnage: number;
  loadLevel: HubLoadLevel;
  docks: LoadingDock[];
}

export type WeatherSeverity = 'clear' | 'advisory' | 'warning' | 'severe';
export type WeatherCondition = 'clear' | 'snow' | 'heavy_rain' | 'fog' | 'dust_storm' | 'wind';

export interface WeatherSegment {
  id: string;
  segmentName: BilingualText;
  condition: WeatherCondition;
  severity: WeatherSeverity;
  tempC: number;
  windKmh: number;
  visibilityKm: number;
  alertText?: BilingualText;
}

export type TrafficLevel = 'smooth' | 'moderate' | 'heavy' | 'bottleneck';

export interface RoadConstructionZone {
  id: string;
  location: BilingualText;
  delayMinutes: number;
  description: BilingualText;
}

export type PoiType = 'fuel_diesel' | 'rest_complex' | 'weighbridge';
export type FuelAvailability = 'available' | 'limited' | 'outage';

export interface RoutePoi {
  id: string;
  corridorId: string;
  type: PoiType;
  name: BilingualText;
  kmMarker: number;
  rating: number;
  fuelAvailability?: FuelAvailability;
  queueMinutes?: number;
  isOpen24h: boolean;
  amenities: BilingualText;
}

export interface Corridor {
  id: string;
  name: BilingualText;
  originHubId: string;
  destinationHubId: string;
  distanceKm: number;
  estimatedHours: number;
  activeVehiclesCount: number;
  avgProgressPct: number;
  trafficLevel: TrafficLevel;
  congestionPct: number;
  weatherSegments: WeatherSegment[];
  constructionZones: RoadConstructionZone[];
}

export type CargoPriority = 'critical' | 'high' | 'standard';

export interface PendingCargo {
  id: string;
  referenceCode: string;
  title: BilingualText;
  originHubId: string;
  destinationHubId: string;
  corridorId: string;
  requiredVehicleType: VehicleType;
  weightTons: number;
  slaDeadlineHours: number;
  priority: CargoPriority;
  requiresColdChain: boolean;
}

export interface Waybill {
  id: string;
  waybillNumber: string;
  cargoRef: string;
  cargoTitle: BilingualText;
  vehicleCode: string;
  plateFa: string;
  plateEn: string;
  driverName: BilingualText;
  corridorName: BilingualText;
  sealId: string;
  declaredWeightKg: number;
  verifiedWeightKg: number;
  sealVerified: boolean;
  slaRemainingHours: number;
  slaTotalHours: number;
  status: 'in_transit' | 'delivered' | 'at_dock' | 'delayed';
  issuedAt: string;
}

export type TicketCategory = 'roadside' | 'dock_delay' | 'waybill_issue' | 'gps_system';
export type TicketPriority = 'critical' | 'high' | 'medium' | 'low';
export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export interface TicketMessage {
  id: string;
  sender: BilingualText;
  role: 'operator' | 'field';
  timestamp: string;
  text: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  title: string;
  relatedUnit: string;
  slaMinutesRemaining: number;
  createdAt: string;
  messages: TicketMessage[];
}

export type CloudflareConnectionMode = 'rest_api' | 'worker_proxy';

export type CloudflareFreeModel =
  | '@cf/meta/llama-3.1-8b-instruct'
  | '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
  | '@cf/google/gemma-3-12b-it'
  | '@cf/mistral/mistral-7b-instruct-v0.1';

export interface WorkerMonthlyUsage {
  used: number;
  limit: number;
  month: string;
}

export interface CloudflareConfig {
  connectionMode: CloudflareConnectionMode;
  accountId: string;
  apiToken: string;
  workerBaseUrl: string;
  bearerToken?: string;
  selectedModel: string;
  corsProxyPrefix?: string;
  monthlyUsage: WorkerMonthlyUsage;
  quotaReached: boolean;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  timestamp: string;
  source: 'cloudflare';
  mode?: CloudflareConnectionMode;
  content: string;
  requestId?: string;
  clientRttMs?: number;
  totalWorkerMs?: number | null;
  upstreamMs?: number | null;
  colo?: string | null;
}

export interface RbacPermissionRow {
  windowId: WindowId;
  windowLabel: BilingualText;
  read: boolean;
  create: boolean;
  edit: boolean;
  approve: boolean;
}

export interface OperatorProfile {
  name: BilingualText;
  employeeId: string;
  organization: BilingualText;
  jobTitle: BilingualText;
  shift: BilingualText;
  clearanceLevel: BilingualText;
  hubAssignment: BilingualText;
}
