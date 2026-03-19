#!/bin/bash

# Configuration
URL="http://localhost:4321/api/full-process"
BATCH_SIZE=10
DB_URL="postgresql://postgres:thinka_password@localhost:5433/postgres"

echo "Fetching pending product IDs..."
IDS=$(psql "$DB_URL" -t -c "SELECT id FROM products WHERE status = 'pending' ORDER BY id;")

# Convert to array
ID_ARRAY=($IDS)
TOTAL=${#ID_ARRAY[@]}

echo "Found $TOTAL pending products. Starting processing in batches of $BATCH_SIZE..."

for ((i=0; i<$TOTAL; i+=$BATCH_SIZE)); do
    BATCH=("${ID_ARRAY[@]:i:BATCH_SIZE}")
    # Join array into JSON format
    JSON_IDS=$(printf ",%s" "${BATCH[@]}")
    JSON_IDS="[${JSON_IDS:1}]"
    
    echo "Processing batch $((i/BATCH_SIZE + 1)) of $(( (TOTAL+BATCH_SIZE-1)/BATCH_SIZE ))..."
    
    curl -X POST "$URL" \
         -H "Content-Type: application/json" \
         -d "{\"productIds\": $JSON_IDS}" \
         --silent --show-error
    
    echo " Batch completed."
done

echo "Workflow finished."
