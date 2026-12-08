                    {chartType === type && <span className="chart-selected-mark"> ✓</span>}
                  </button>
                ))}
              </div>

              <button
                className="upload-button generate-button"
                onClick={generateChart}
                disabled={chartLoading || !xColumn || !yColumn}
              >
                <BarChart3 size={18} />
                {chartLoading ? "Generating..." : "Generate Chart"}
              </button>

              {chartError && (
                <p className="error-message">{chartError}</p>
              )}
            </div>

            {customChart && (
              <div className="panel custom-chart">
                <h2>{customChart.title}</h2>

                <p className="muted">
                  {customChart.aggregation !== "none" &&
                    `Aggregation: ${customChart.aggregation}`}
                </p>

                {renderChart()}
              </div>
            )}

            {dashboard.chart?.labels?.length > 0 && (
              <div className="panel">
                <h2>Automatic Dataset Overview</h2>
                <p className="muted">{dashboard.chart.title}</p>

                <ResponsiveContainer width="100%" height={300}>
                  <BarChart
                    data={dashboard.chart.labels.map((label, index) => ({
                      name: label,
                      value: dashboard.chart.values[index]
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="value" fill="#818cf8" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="panel transactions-panel">
              <h2>Dataset Preview</h2>
              <p className="muted">
                Showing up to 100 records.
              </p>

              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      {dashboard.columns.map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {dashboard.preview?.map((row, index) => (
                      <tr key={index}>
                        {dashboard.columns.map((column) => (
                          <td key={column}>
                            {row[column] == null
                              ? "-"
                              : String(row[column])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
