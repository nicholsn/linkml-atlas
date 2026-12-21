# Trace a metric to a source field

An analyst is reviewing Acme’s Weekly Active Users metric. They want to see how the count connects to a user identifier. You’ll follow one dependency, isolate the route to the field and download a three-record diagram that the analyst can explore offline.

## Open one branch

1. Open the [Acme branch example](https://www.nolan-nichols.com/linkml-atlas/branches.html). The drawing starts with just **Weekly Active Users**. The counter shows **1 of 32 nodes**.
2. In the inspector, find **Branches**. Under **Outgoing**, select **+ dependsOn**. You should see two new records, **Active User** and **Weekly Active Users count**.
3. Select **Weekly Active Users count** once. If a record is outside the drawing area, select its name under the open branch in the inspector.

Check the inspector heading. It should end in **count**. You’re now looking at the computation behind the metric.

## Follow the arrows to the field

1. Choose **Find path**. Check that **From** says **Weekly Active Users count**.
2. In **To**, type `user id` and press Enter to select `user_id`. Choose **Outgoing**.
3. Read the two hops in the preview. The computation points to **User Events** through `derivedFrom`. That table points to **user_id** through `fields`.
4. Try **Incoming**. Atlas reports no incoming path because this search follows the arrows backwards. Switch back to **Outgoing** and choose **Show path**.

If the preview shows a different route, check the two names. In particular, the **From** field should say **Weekly Active Users count**. To start over, reopen the [branch example](https://www.nolan-nichols.com/linkml-atlas/branches.html).

The drawing still has three nodes, but the names have changed. You should see **Weekly Active Users count → User Events → user_id**. The path finder could reach the field even while its branch was closed.

## Check what the analyst will receive

Open **Views**. Compare the two download counts. **Full dataset** includes all 32 records. Choose **Preview subgraph**, which shows **3 nodes · 2 links**.

1. Set **Shared view name** to `User ID lineage`. Check **Nodes**, **Links** and **Values** for the names, relationships and labels you intend to include.
2. In **Recipient preview**, choose **All**. Only the three records should appear. Search for `event_name`, another field on User Events. You should see **No matches**.
3. Choose **Download HTML**. Open the downloaded file in a browser and select the `derivedFrom` arrow. The analyst can inspect the two ends of the link without opening the Acme bundle.

Compare your file with the [finished Acme path](https://www.nolan-nichols.com/linkml-atlas/acme-path.html). For your own data, learn how to [trace selected relationships](../how-to/trace.md) and [review or hide values before sharing](../how-to/redact.md).
