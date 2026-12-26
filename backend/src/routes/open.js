import { Router } from "express";
import { handleOpen } from "../controllers/openController.js";

const router = Router();

router.post("/", handleOpen);

export default router;
