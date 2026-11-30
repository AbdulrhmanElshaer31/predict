import { predictPrice } from './predict.service.js';

export async function predict(req, res) {
  const result = await predictPrice(req.body);

  res.status(200).json({
    success: true,
    predicted_price: result.predicted_price,
    currency: result.currency,
  });
}
