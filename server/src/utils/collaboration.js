const Repository = require("../models/Repository");
const Notification = require("../models/Notification");
const AuditLog = require("../models/AuditLog");
const User = require("../models/User");

async function accessibleRepository(id, userId, { write = false } = {}) {
  const repository = await Repository.findById(id).populate("owner", "name username");
  if (!repository) return { error: "Repository not found.", status: 404 };
  const isOwner = String(repository.owner._id) === String(userId);
  const collaborator = repository.collaborators.find((member) => String(member.user) === String(userId));
  if (repository.visibility === "private" && !isOwner && !collaborator) return { error: "Repository not found.", status: 404 };
  if (write && repository.archived) return { error: "Unarchive this repository before making changes.", status: 409 };
  if (write && !isOwner && !["write", "admin"].includes(collaborator?.permission)) return { error: "You do not have write access to this repository.", status: 403 };
  return { repository, isOwner, collaborator };
}

async function notifyUsers(userIds, notification) {
  const uniqueIds = [...new Set(userIds.filter(Boolean).map(String))].filter((id) => id !== String(notification.actor || ""));
  if (!uniqueIds.length) return;
  const preference = notification.type.startsWith("issue") ? "issues" : notification.type.startsWith("pull_request") ? "pullRequests" : notification.type.startsWith("discussion") ? "discussions" : null;
  const users = await User.find({ _id: { $in: uniqueIds } }).select("notificationPreferences");
  const recipients = users.filter((user) => !preference || user.notificationPreferences?.[preference] !== false).map((user) => user._id);
  if (recipients.length) await Notification.insertMany(recipients.map((recipient) => ({ ...notification, recipient })));
}

async function audit({ actor, action, targetType, targetId, details = "" }) {
  return AuditLog.create({ actor, action, targetType, targetId, details });
}

module.exports = { accessibleRepository, notifyUsers, audit };
