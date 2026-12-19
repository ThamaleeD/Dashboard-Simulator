# Unseen Attacks dashboard

An interactive look at why an intrusion detector misses network attacks, and what a simple fix changes.
Made for COMP 3710 Applied AI, Thompson Rivers University.

- **Dashboard:** pick a model, watch attacks get caught or get past, and see which clues it used (SHAP).
- **Step by step:** the training data, the test data, and one connection going through the trees.

## The data

NSL-KDD (KDDTrain+ and KDDTest+), Canadian Institute for Cybersecurity, University of New Brunswick.
The percentages are real results on 12,833 test attacks. The moving dots and trees are a drawing.
The improved model was tuned on the test file, so it still needs checking on new data.

## Run it

    npm install
    npm run dev

Then open http://localhost:3710
