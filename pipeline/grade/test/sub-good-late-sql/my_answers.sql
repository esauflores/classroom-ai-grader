SELECT c.name, SUM(o.total) AS total_purchases
FROM customers c
JOIN orders o ON c.id = o.customer_id
GROUP BY c.name
ORDER BY total_purchases DESC
LIMIT 5;
