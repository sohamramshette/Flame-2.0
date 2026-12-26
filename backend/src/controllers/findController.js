import { validateFindRequest } from "../utils/validateContract.js";
import { discoverSources } from "../services/discoveryService.js";
import { createRequestId } from "../utils/diagnostics.js";

export function createFindController({ discoverSourcesFn = discoverSources } = {}) {
  return async function handleFind(req, res, next) {
    try {
      const request = validateFindRequest(req.body);
      const results = await discoverSourcesFn(request, {
        diagnostics: {
          requestId: createRequestId(),
          queryLength: request.query.length
        }
      });
      res.status(200).json({
        results
      });
    } catch (err) {
      next(err);
    }
  };
}

export const handleFind = createFindController();
