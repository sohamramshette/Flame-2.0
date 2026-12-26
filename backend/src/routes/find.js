import { Router } from "express";
import { handleFind } from "../controllers/findController.js";

const router = Router();

router.post("/", handleFind);

export default router;
