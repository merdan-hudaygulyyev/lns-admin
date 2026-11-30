const serverless = require("serverless-http");
const app = require("../dist/app").default;

module.exports = serverless(app, {
  request(request, event) {
    console.log("VERCEL_EVENT_DEBUG", JSON.stringify({
      eventKeys: Object.keys(event),
      path: event.path,
      rawPath: event.rawPath,
      requestPath: event.requestPath,
      url: request.url,
      headers: request.headers,
    }));
  },
});
