const Activity = require("../models/Activity");

function recordActivity({ user, repository, repositoryName, type, summary, details = "" }) {
  return Activity.create({ user, repository, repositoryName, type, summary, details });
}

module.exports = recordActivity;
