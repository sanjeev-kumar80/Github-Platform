const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
const Organization = require("../models/Organization");
const Repository = require("../models/Repository");
const User = require("../models/User");
const requireAuth = require("../middleware/requireAuth");
const { audit } = require("../utils/collaboration");

const router = express.Router();
router.use(requireAuth);
const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");
const slugify = (value) => String(value || "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

async function loadOrganization(id, userId) {
  if (!mongoose.isValidObjectId(id)) return null;
  const organization = await Organization.findById(id);
  if (!organization || !organization.members.some((member) => String(member.user) === String(userId))) return null;
  return organization;
}
function isManager(organization, userId) { return organization.members.some((member) => String(member.user) === String(userId) && ["owner", "admin"].includes(member.role)); }

router.get("/", wrap(async (req, res) => {
  const organizations = await Organization.find({ "members.user": req.user._id }).sort({ name: 1 });
  res.json({ success: true, organizations });
}));

router.post("/", wrap(async (req, res) => {
  const name = String(req.body.name || "").trim();
  const slug = slugify(req.body.slug || name);
  if (name.length < 2 || name.length > 100 || slug.length < 3) return res.status(400).json({ success: false, message: "Organization name and slug are required." });
  const organization = await Organization.create({ name, slug, description: String(req.body.description || "").slice(0, 300), members: [{ user: req.user._id, role: "owner" }] });
  await audit({ actor: req.user._id, action: "organization.created", targetType: "organization", targetId: organization._id, details: slug });
  res.status(201).json({ success: true, organization });
}));

router.get("/:organizationId", wrap(async (req, res) => {
  const organization = await loadOrganization(req.params.organizationId, req.user._id);
  if (!organization) return res.status(404).json({ success: false, message: "Organization not found." });
  await organization.populate("members.user", "name username email");
  await organization.populate("teams.members", "name username");
  await organization.populate("teams.repositoryAccess", "name visibility");
  res.json({ success: true, organization });
}));

router.post("/:organizationId/invitations", wrap(async (req, res) => {
  const organization = await loadOrganization(req.params.organizationId, req.user._id);
  if (!organization) return res.status(404).json({ success: false, message: "Organization not found." });
  if (!isManager(organization, req.user._id)) return res.status(403).json({ success: false, message: "Organization admin access is required." });
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ success: false, message: "Enter a valid email address." });
  if (organization.invitations.length > 200) organization.invitations = organization.invitations.filter((invite) => invite.expiresAt > new Date());
  const token = crypto.randomBytes(24).toString("hex");
  organization.invitations.push({ email, role: req.body.role === "admin" ? "admin" : "member", tokenHash: hash(token), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
  await organization.save();
  res.status(201).json({ success: true, message: "Invitation created. Share this one-time invite token with the member.", invitationToken: token, email, organization: organization.slug });
}));

router.post("/:organizationId/invitations/accept", wrap(async (req, res) => {
  const organization = await Organization.findById(req.params.organizationId);
  const tokenHash = hash(String(req.body.token || ""));
  const invitation = organization?.invitations.find((invite) => invite.tokenHash === tokenHash && invite.expiresAt > new Date() && invite.email === req.user.email);
  if (!organization || !invitation) return res.status(400).json({ success: false, message: "Invitation is invalid, expired, or belongs to another email." });
  if (!organization.members.some((member) => String(member.user) === String(req.user._id))) organization.members.push({ user: req.user._id, role: invitation.role });
  organization.invitations = organization.invitations.filter((invite) => invite.tokenHash !== tokenHash);
  await organization.save();
  await audit({ actor: req.user._id, action: "organization.invitation.accepted", targetType: "organization", targetId: organization._id, details: organization.slug });
  res.json({ success: true, message: `You joined ${organization.name}.` });
}));

router.post("/:organizationId/teams", wrap(async (req, res) => {
  const organization = await loadOrganization(req.params.organizationId, req.user._id);
  if (!organization) return res.status(404).json({ success: false, message: "Organization not found." });
  if (!isManager(organization, req.user._id)) return res.status(403).json({ success: false, message: "Organization admin access is required." });
  const name = String(req.body.name || "").trim();
  if (name.length < 2 || name.length > 80) return res.status(400).json({ success: false, message: "Team name must be 2–80 characters." });
  if (organization.teams.some((team) => team.name.toLowerCase() === name.toLowerCase())) return res.status(409).json({ success: false, message: "A team with that name already exists." });
  organization.teams.push({ name });
  await organization.save();
  res.status(201).json({ success: true, team: organization.teams.at(-1) });
}));

router.patch("/:organizationId/teams/:teamId/members", wrap(async (req, res) => {
  const organization = await loadOrganization(req.params.organizationId, req.user._id);
  if (!organization) return res.status(404).json({ success: false, message: "Organization not found." });
  if (!isManager(organization, req.user._id)) return res.status(403).json({ success: false, message: "Organization admin access is required." });
  const team = organization.teams.id(req.params.teamId);
  const user = await User.findOne({ username: String(req.body.username || "").toLowerCase() }).select("_id");
  if (!team || !user || !organization.members.some((member) => String(member.user) === String(user._id))) return res.status(404).json({ success: false, message: "Team or organization member not found." });
  const exists = team.members.some((id) => String(id) === String(user._id));
  if (req.body.remove === true) team.members = team.members.filter((id) => String(id) !== String(user._id));
  else if (!exists) team.members.push(user._id);
  await organization.save();
  res.json({ success: true, message: req.body.remove ? "Member removed from team." : "Member added to team." });
}));

router.patch("/:organizationId/teams/:teamId/repositories", wrap(async (req, res) => {
  const organization = await loadOrganization(req.params.organizationId, req.user._id);
  if (!organization) return res.status(404).json({ success: false, message: "Organization not found." });
  if (!isManager(organization, req.user._id)) return res.status(403).json({ success: false, message: "Organization admin access is required." });
  const team = organization.teams.id(req.params.teamId);
  const repository = await Repository.findOne({ _id: req.body.repositoryId, owner: req.user._id });
  if (!team || !repository) return res.status(404).json({ success: false, message: "Team or repository not found." });
  const remove = req.body.remove === true;
  if (remove) team.repositoryAccess = team.repositoryAccess.filter((id) => String(id) !== String(repository._id));
  else if (!team.repositoryAccess.some((id) => String(id) === String(repository._id))) team.repositoryAccess.push(repository._id);
  const writeMembers = team.members;
  if (!remove) {
    for (const userId of writeMembers) {
      if (!repository.collaborators.some((item) => String(item.user) === String(userId))) repository.collaborators.push({ user: userId, permission: req.body.permission === "write" ? "write" : "read" });
    }
  } else {
    repository.collaborators = repository.collaborators.filter((item) => !writeMembers.some((id) => String(id) === String(item.user)));
  }
  repository.organization = remove ? null : organization._id;
  await Promise.all([organization.save(), repository.save()]);
  res.json({ success: true, message: remove ? "Repository access removed from team." : "Repository access granted to team." });
}));

router.post("/repositories/:repositoryId/collaborators", wrap(async (req, res) => {
  const repository = await Repository.findOne({ _id: req.params.repositoryId, owner: req.user._id });
  if (!repository) return res.status(404).json({ success: false, message: "Repository not found." });
  const user = await User.findOne({ username: String(req.body.username || "").toLowerCase(), isEmailVerified: true }).select("_id name username");
  if (!user) return res.status(404).json({ success: false, message: "Verified account not found." });
  const permission = ["read", "write", "admin"].includes(req.body.permission) ? req.body.permission : "read";
  const current = repository.collaborators.find((member) => String(member.user) === String(user._id));
  if (current) current.permission = permission; else repository.collaborators.push({ user: user._id, permission });
  await repository.save();
  res.json({ success: true, collaborator: { id: user.id, username: user.username, name: user.name, permission } });
}));

router.delete("/repositories/:repositoryId/collaborators/:userId", wrap(async (req, res) => {
  const repository = await Repository.findOne({ _id: req.params.repositoryId, owner: req.user._id });
  if (!repository) return res.status(404).json({ success: false, message: "Repository not found." });
  repository.collaborators = repository.collaborators.filter((member) => String(member.user) !== req.params.userId);
  await repository.save();
  res.json({ success: true, message: "Collaborator access removed." });
}));

module.exports = router;
