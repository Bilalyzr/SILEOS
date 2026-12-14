/**
 * Hostel workspace sub-pages: /hostel/{buildings-rooms, allocation, residents, roll-call, gate-passes, mess,
 * complaints}. All seven live in src/pages/hostel/ on the real hostel API and are re-exported here so App.tsx's
 * lazy imports stay unchanged. The dashboard lives in CampusRoleDashboard.
 */
export { HostelBuildingsRooms } from "@/pages/hostel/BuildingsRooms";
export { HostelAllocation } from "@/pages/hostel/Allocation";
export { HostelResidents } from "@/pages/hostel/Residents";
export { HostelRollCall } from "@/pages/hostel/RollCall";
export { HostelGatePasses } from "@/pages/hostel/GatePasses";
export { HostelMess } from "@/pages/hostel/Mess";
export { HostelComplaints } from "@/pages/hostel/Complaints";
